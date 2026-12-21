import { build, type Plugin } from 'vite'
import path from 'path'
import fs from 'fs-extra'
import glob from 'glob'
import { instrumentationPlugin } from './plugins/instrumentationPlugin'
import {
  instrumentMode,
  reactInstrumentPlugin,
  runtimeSource,
} from '../costmodel/instrument/plugin'

const pkg = require(path.join(process.cwd(), 'package.json'))

const enableInstrumentation = process.argv.includes('--instrument')
// The profiling react-dom build logs every component render into the
// performance timeline, which inflates script time for render-heavy versions.
const useReactProfiling = !process.argv.includes('--no-react-profiling')
// Adds a `<signals version>-coarse` arm built from the same package, with a
// global set before the app loads that keeps every signals hook on coarse
// re-runs instead of promoting it to path signals.
const buildCoarseArm = process.argv.includes('--coarse-arm')
// COSTMODEL_INSTRUMENT=counts|phases inserts the cost-model counters and
// phase timestamps into react-dom (costmodel/instrument) and loads its runtime
// ahead of the app.
const reactInstrument = instrumentMode()

// `--arms=k2m50,counters,k1-counters` adds one `<signals version>-<arm>` arm
// per name, each setting signals tuning globals before the app loads:
// `coarse` keeps every hook coarse, `k<N>` promotes a hook after N unchanged
// coarse hits, `m<N>` caps promotions per dispatch at N, and `counters`
// enables the library's operation counters (read back by the runner).
const argValue = (name: string): string | undefined =>
  process.argv
    .find((a) => a.startsWith(`--${name}=`))
    ?.slice(name.length + 3)

const armNames = [
  ...(buildCoarseArm ? ['coarse'] : []),
  ...(argValue('arms')?.split(',').filter(Boolean) ?? []),
]

function armGlobals(arm: string): string[] {
  const tokens = arm.split('-')
  return tokens.map((token) => {
    if (token === 'coarse') {
      return 'window.__REACT_REDUX_SIGNALS_COARSE_ONLY__ = true'
    }
    if (token === 'counters') {
      return 'window.__REACT_REDUX_SIGNALS_COUNTERS__ = {}'
    }
    const tuning = /^k(\d+)(?:m(\d+))?$|^m(\d+)$/.exec(token)
    if (!tuning) throw new Error(`Unknown arm token "${token}" in "${arm}"`)
    const [, after, capWithK, capAlone] = tuning
    const cap = capWithK ?? capAlone
    return [
      after !== undefined
        ? `window.__REACT_REDUX_SIGNALS_PROMOTE_AFTER__ = ${after}`
        : '',
      cap !== undefined
        ? `window.__REACT_REDUX_SIGNALS_PROMOTE_CAP__ = ${cap}`
        : '',
    ]
      .filter(Boolean)
      .join('; ')
  })
}

// Only scenarios named here are built (all when absent).
const scenarioFilter = argValue('scenarios')?.split(',').filter(Boolean)

const readFolderNames = (searchDir: string) => {
  return glob.sync('*/', { cwd: searchDir }).map((s) => s.replace('/', ''))
}

const allScenarios = readFolderNames(path.resolve('src/scenarios')).filter(
  (s) => !scenarioFilter || scenarioFilter.includes(s),
)

const packageVersions: string[] = Object.keys(pkg.dependencies)
  .filter((key) => key.startsWith('react-redux-'))
  .map((s) => s.replace('react-redux-', ''))

interface ArmInfo {
  packageVersion: string
  globals: string[]
}

const arms = new Map<string, ArmInfo>()
for (const v of packageVersions) {
  arms.set(v, { packageVersion: v, globals: [] })
}
for (const v of packageVersions.filter((v) => v.includes('signals'))) {
  for (const arm of armNames) {
    arms.set(`${v}-${arm}`, { packageVersion: v, globals: armGlobals(arm) })
  }
}

const availableVersions = [...arms.keys()]

const outputDir = path.join(__dirname, '../dist')

interface BuildOptions {
  scenarioName: string
  reactReduxVersion: string
}

async function bundle(options: BuildOptions) {
  const { scenarioName, reactReduxVersion } = options

  const outputFolder = path.join('dist', reactReduxVersion, scenarioName)
  const entryPoint = path.join('src/scenarios', scenarioName, 'index.tsx')

  const { packageVersion, globals } = arms.get(reactReduxVersion)!
  const reactReduxPackageVersion = `react-redux-${packageVersion}`
  const reactReduxPkgDir = path.dirname(
    require.resolve(`${reactReduxPackageVersion}/package.json`),
  )
  const reactReduxPkg = require(`${reactReduxPackageVersion}/package.json`)
  // Signals versions resolve to the `react-redux/signals` entry, which
  // re-exports the stock API with `Provider` and `useSelector` pointed at
  // `SignalProvider` and `useSignalSelector`. Scenario code stays unchanged.
  const isSignalsVersion = reactReduxVersion.includes('signals')
  const exportsEntry =
    (isSignalsVersion && reactReduxPkg.exports?.['./signals']?.import) ||
    reactReduxPkg.exports?.['.']?.import
  // Prefer ESM entry from exports, fall back to CJS
  const reactReduxEntry = exportsEntry
    ? path.join(reactReduxPkgDir, exportsEntry)
    : require.resolve(reactReduxPackageVersion)
  const reactDomProfilingPath = require.resolve('react-dom/profiling')

  // Use resolveId hooks instead of resolve.alias to ensure exact matching.
  // resolve.alias does prefix matching which breaks with pnpm symlinks
  // (e.g. node_modules/react-redux → yalc version overrides the alias).
  const reactDomProfilingPlugin: Plugin = {
    name: 'react-dom-profiling',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'react-dom/client') {
        return reactDomProfilingPath
      }
    },
  }

  const reactReduxResolvePlugin: Plugin = {
    name: 'react-redux-version-resolve',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'react-redux') {
        return reactReduxEntry
      }
    },
  }

  // Fix @babel/runtime CJS interop for react-redux 8.1.1.
  // @babel/runtime's package.json exports map `./helpers/*` with an `import`
  // condition pointing to `./helpers/esm/*`. Vite resolves with ESM conditions,
  // so CJS `require("@babel/runtime/helpers/interopRequireDefault")` gets the
  // ESM version. Vite then wraps it in __toCommonJS which returns a module
  // object instead of the function itself, crashing the CJS consumer.
  // Force CJS resolution for these helpers.
  const babelRuntimeCjsFixPlugin: Plugin = {
    name: 'babel-runtime-cjs-fix',
    enforce: 'pre',
    resolveId(source) {
      if (
        source.startsWith('@babel/runtime/helpers/') &&
        !source.includes('/esm/')
      ) {
        // Resolve to the CJS file directly, bypassing the exports map
        const helperName = source.replace('@babel/runtime/helpers/', '')
        try {
          const cjsPath = require.resolve(
            `@babel/runtime/helpers/${helperName}`,
          )
          return cjsPath
        } catch {
          return undefined
        }
      }
    },
  }

  await build({
    configFile: false,
    root: process.cwd(),
    logLevel: 'warn',
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
      'process.env.NAME': JSON.stringify(scenarioName),
      'process.env.RR_VERSION': JSON.stringify(reactReduxVersion),
    },
    plugins: [
      ...(useReactProfiling ? [reactDomProfilingPlugin] : []),
      reactReduxResolvePlugin,
      babelRuntimeCjsFixPlugin,
      ...(enableInstrumentation ? [instrumentationPlugin()] : []),
      ...(reactInstrument ? [reactInstrumentPlugin(reactInstrument)] : []),
    ],
    build: {
      outDir: outputFolder,
      emptyOutDir: true,
      sourcemap: false,
      minify: false,
      rollupOptions: {
        input: entryPoint,
        output: {
          format: 'esm',
          entryFileNames: 'app.js',
          chunkFileNames: '[name].js',
          manualChunks(id: string) {
            const normalized = id.replace(/\\/g, '/')
            // Only classify files inside node_modules
            if (!normalized.includes('/node_modules/')) return
            if (
              normalized.includes('/react-dom/') ||
              normalized.includes('/scheduler/')
            ) {
              return 'react-dom'
            }
            if (normalized.includes('/node_modules/react/')) {
              return 'react'
            }
            if (
              normalized.includes('/node_modules/react-redux/') ||
              normalized.includes('/node_modules/react-redux-')
            ) {
              return 'react-redux'
            }
            if (
              normalized.includes('/@reduxjs/toolkit/') ||
              normalized.includes('/node_modules/redux/') ||
              normalized.includes('/node_modules/reselect/') ||
              normalized.includes('/node_modules/immer/') ||
              normalized.includes('/node_modules/redux-thunk/') ||
              normalized.includes('/use-sync-external-store/')
            ) {
              return 'redux-toolkit'
            }
          },
        },
      },
    },
  })

  // Copy over the HTML host page
  let html = fs.readFileSync('src/common/index.html', 'utf8')
  const headScripts = [
    ...(globals.length > 0 ? [globals.join('; ')] : []),
    ...(reactInstrument ? [runtimeSource()] : []),
  ]
  if (headScripts.length > 0) {
    const moduleScript = '<script type="module" src="./app.js"></script>'
    if (!html.includes(moduleScript)) {
      throw new Error('index.html is missing the app.js module script')
    }
    const scripts = headScripts.map((s) => `<script>${s}</script>`).join('\n    ')
    html = html.replace(moduleScript, `${scripts}\n    ${moduleScript}`)
  }
  fs.writeFileSync(path.join(outputFolder, 'index.html'), html)
}

function generateDistIndex(versions: string[], scenarios: string[]) {
  const links = versions
    .map((version) => {
      const scenarioLinks = scenarios
        .map(
          (s) =>
            `      <li><a href="./${version}/${s}/index.html">${s}</a></li>`,
        )
        .join('\n')
      return `    <h2>${version}</h2>\n    <ul>\n${scenarioLinks}\n    </ul>`
    })
    .join('\n')

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>React-Redux Benchmarks</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 800px; margin: 2rem auto; padding: 0 1rem; }
    h1 { border-bottom: 1px solid #ccc; padding-bottom: 0.5rem; }
    h2 { margin-top: 1.5rem; color: #333; }
    ul { columns: 2; column-gap: 2rem; }
    li { margin: 0.25rem 0; }
    a { color: #0366d6; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <h1>React-Redux Benchmarks</h1>
${links}
</body>
</html>`

  fs.writeFileSync(path.join(outputDir, 'index.html'), html)
  console.log('Generated dist/index.html')
}

async function main() {
  fs.removeSync(outputDir)
  fs.ensureDirSync(outputDir)

  console.log('Preparing to build scenarios: ', allScenarios)

  for (const version of availableVersions) {
    console.log(`Building projects for version: ${version}...`)

    const bundlePromises = allScenarios.map((scenarioName) =>
      bundle({ scenarioName, reactReduxVersion: version }),
    )
    await Promise.all(bundlePromises)
  }

  generateDistIndex(availableVersions, allScenarios)
}

console.log('Available versions: ', availableVersions)
console.log('React profiling build: ', useReactProfiling)
if (reactInstrument) console.log('React instrumentation: ', reactInstrument)
console.log('Available scenarios: ', allScenarios)

main()
