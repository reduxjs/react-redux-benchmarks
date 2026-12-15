import { build, type Plugin } from 'vite'
import path from 'path'
import fs from 'fs-extra'
import glob from 'glob'
import { instrumentationPlugin } from './plugins/instrumentationPlugin'
import { reactCompilerPlugin, compilerStats } from './plugins/reactCompilerPlugin'

// `--use-store` adds the `use-store` and `use-store-sync` arms: the use(store)
// port of each scenario in src/scenarios/<name>/store/, built against the React from
// react/react#38728 in .react-builds/. Every arm in that build, react-redux
// included, then uses the same vendored React and runs through React
// Compiler, so only the state library differs between arms. Without the flag
// nothing changes: npm React, no compiler, no use-store arm.
const useStore = process.argv.includes('--use-store')
const useCompiler = useStore
export const STORE_VERSION = 'use-store'
// The same ports with every timed store update wrapped in flushSync, so it
// renders synchronously in the same task like a react-redux dispatch instead
// of as a transition. Separates what transitions contribute from the rest.
export const STORE_SYNC_VERSION = 'use-store-sync'
const STORE_VERSIONS = [STORE_VERSION, STORE_SYNC_VERSION]
// react-redux 9.3.0 given the same optimisation budget as the store ports:
// src/scenarios/<name>/tuned/index.tsx where a scenario has one (memoized or
// shared selectors, derived state kept in the store, props instead of
// per-row subscriptions), otherwise the stock scenario. See FAIRNESS.md.
export const TUNED_VERSION = '9.3.0-tuned'
const SEEDED_RANDOM =
  'globalThis.__libRandom = (() => { let a = 0x2545f491; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } })(); ' +
  'Math.random = (() => { let a = 0x9e3779b9; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } })()'
const reactBuildsDir = path.join(__dirname, '../.react-builds')

const pkg = require(path.join(process.cwd(), 'package.json'))

const enableInstrumentation = process.argv.includes('--instrument')
// The profiling react-dom build logs every component render into the
// performance timeline, which inflates script time for render-heavy versions.
// `--use-store` implies `--no-react-profiling`: with the profiling react-dom and
// the CDP Performance domain, scenarios that re-render ~5000 components every
// 13 ms stop responding within seconds, in both arms.
const useReactProfiling =
  !process.argv.includes('--no-react-profiling') && !useStore
// Adds a `<signals version>-coarse` arm built from the same package, with a
// global set before the app loads that keeps every signals hook on coarse
// re-runs instead of promoting it to path signals.
const buildCoarseArm = process.argv.includes('--coarse-arm')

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

const availableVersions = [
  ...arms.keys(),
  ...(useStore ? [TUNED_VERSION, ...STORE_VERSIONS] : []),
]

// BENCH_DIST lets parallel builds write to separate folders.
const distName = process.env.BENCH_DIST || 'dist'
const outputDir = path.join(__dirname, '..', distName)

interface BuildOptions {
  scenarioName: string
  reactReduxVersion: string
}

async function bundle(options: BuildOptions) {
  const { scenarioName, reactReduxVersion } = options

  const outputFolder = path.join(distName, reactReduxVersion, scenarioName)
  const isStore = STORE_VERSIONS.includes(reactReduxVersion)
  const isTuned = reactReduxVersion === TUNED_VERSION
  const tunedEntry = path.join('src/scenarios', scenarioName, 'tuned', 'index.tsx')
  const entryPoint = isStore
    ? path.join('src/scenarios', scenarioName, 'store', 'index.tsx')
    : isTuned && fs.existsSync(tunedEntry)
      ? tunedEntry
      : path.join('src/scenarios', scenarioName, 'index.tsx')
  if (isStore && !fs.existsSync(entryPoint)) {
    console.log(`  (no store port for ${scenarioName}, skipping)`)
    return
  }

  const { packageVersion, globals: armGlobalList } = isStore || isTuned
    ? { packageVersion: '9.3.0', globals: [] as string[] }
    : arms.get(reactReduxVersion)!
  // In a --use-store build every arm gets the same seeded Math.random, so
  // scenarios that roll dice (entity-list, derived-selectors, rapid-dispatch,
  // ...) replay the same sequence in every arm and their DOM can be compared.
  const globals = useStore ? [SEEDED_RANDOM, ...armGlobalList] : armGlobalList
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

  // Points react, react-dom and scheduler (and their subpaths) at the vendored
  // build for every arm when --use-store is on. The build has no
  // react/compiler-runtime bundle, so that resolves to a shim identical to
  // packages/react/src/ReactCompilerRuntime.js.
  // Library code (redux's randomString, RTK's nanoid, react-dom's random
  // keys) draws from its own generator, so how often an arm's libraries call
  // Math.random doesn't shift the scenario's seeded dice (see SEEDED_RANDOM).
  const libRandomPlugin: Plugin = {
    name: 'lib-random',
    transform(code, id) {
      if (!/[\\/](node_modules|\.react-builds)[\\/]/.test(id)) return
      if (!code.includes('Math.random()')) return
      return {
        code: code.replace(/\bMath\.random\(\)/g, 'globalThis.__libRandom()'),
        map: null,
      }
    },
  }

  const reactBuildsPlugin: Plugin = {
    name: 'react-builds-resolve',
    enforce: 'pre',
    resolveId(source) {
      if (source === 'react/compiler-runtime') {
        return path.join(__dirname, 'plugins/compiler-runtime-shim.js')
      }
      const m = /^(react|react-dom|scheduler)(?:\/(.+))?$/.exec(source)
      if (!m) return
      const file = path.join(reactBuildsDir, m[1], `${m[2] ?? 'index'}.js`)
      if (fs.existsSync(file)) return file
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
      'process.env.STORE_SYNC': JSON.stringify(
        reactReduxVersion === STORE_SYNC_VERSION ? '1' : '0',
      ),
    },
    plugins: [
      ...(useReactProfiling ? [reactDomProfilingPlugin] : []),
      ...(useStore ? [reactBuildsPlugin, libRandomPlugin] : []),
      reactReduxResolvePlugin,
      babelRuntimeCjsFixPlugin,
      ...(useCompiler ? [reactCompilerPlugin()] : []),
      ...(enableInstrumentation ? [instrumentationPlugin()] : []),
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
  if (globals.length > 0) {
    const moduleScript = '<script type="module" src="./app.js"></script>'
    if (!html.includes(moduleScript)) {
      throw new Error('index.html is missing the app.js module script')
    }
    const globalsScript = `<script>${globals.join('; ')}</script>`
    html = html.replace(moduleScript, `${globalsScript}\n    ${moduleScript}`)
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
  if (useCompiler) {
    console.log(
      `React Compiler: ${compilerStats.files} files, ${compilerStats.success} functions compiled, ${compilerStats.failed} bailouts`,
    )
    for (const f of [...new Set(compilerStats.failures)]) console.log('  bailout:', f)
  }
}

console.log('Available versions: ', availableVersions)
console.log('React profiling build: ', useReactProfiling)
console.log('React Compiler: ', useCompiler)
console.log('Available scenarios: ', allScenarios)

main()
