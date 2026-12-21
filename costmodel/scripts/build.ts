// Builds the cost-model harness: one bundle per arm.
//   tsx costmodel/scripts/build.ts --plan <plan.json> --out <dir>
// Usually run through `pnpm costmodel run <plan> --steps build`. The plan's arms are
// built against the React build named by plan.react (a costmodel/libs.json entry,
// default react-38728: react/react#38728, which has unstable_createStore).
// An arm named `<base>-rc` is `<base>.tsx` built in a second pass with the
// React Compiler (oxc); its shared chunks get an `rc-` prefix so compiled and
// plain modules never mix. Output: <out>/{index.html,<arm>.js,...}.
// COSTMODEL_ARMS (comma list) overrides the plan's arms.
// COSTMODEL_INSTRUMENT=counts|phases instruments react-dom (costmodel/instrument)
// and puts its runtime ahead of the count hook.
import { build, type Plugin } from 'vite'
import path from 'path'
import fs from 'fs-extra'
import { reactCompilerPlugin } from './reactCompilerPlugin'
import { libRoot } from './libs'
import { appDir, repoRoot } from './paths'
import {
  instrumentMode,
  reactInstrumentPlugin,
  runtimeSource,
} from '../instrument/plugin'

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : undefined
}
const plan: { arms: string[]; react?: string } = fs.readJsonSync(arg('plan')!)
const outDir = path.resolve(arg('out')!)
const reactBuildsDir = libRoot(plan.react ?? 'react-38728')
const pkgDir = (name: string) =>
  path.dirname(require.resolve(`${name}/package.json`))
const stockDir = pkgDir('react-redux-9.3.0')
// 9.3.2 is the first release with the lean useSelector (plain useSyncExternalStore, no with-selector shim).
const leanDir = pkgDir('react-redux-9.3.2')

const allArms = [
  'rr-scan',
  'rr-signals',
  'store-exact',
  'context-coarse',
  'zustand',
  'zustand-eq',
  'tanstack-store',
  'jotai',
  'rr-scan-rc',
  'store-exact-rc',
  'context-coarse-rc',
  'redux-uses',
  'redux-uses-p',
  'redux-uses-ctx',
  'redux-uses-wrap',
  'redux-uses-sub',
  'redux-uses-all',
  'rr-scan-lean',
]
const arms = process.env.COSTMODEL_ARMS?.split(',') ?? plan.arms
const reactInstrument = instrumentMode()
for (const a of arms)
  if (!allArms.includes(a)) throw new Error(`unknown arm ${a}`)

const resolvePlugin: Plugin = {
  name: 'costmodel-resolve',
  enforce: 'pre',
  resolveId(source) {
    if (source === 'rr-stock')
      return path.join(stockDir, 'dist/react-redux.mjs')
    if (source === 'rr-stock-lean')
      return path.join(leanDir, 'dist/react-redux.mjs')
    if (source === 'rr-signals')
      return path.join(
        libRoot('rr-signals-363e722'),
        'dist/react-redux-signals.mjs',
      )
    if (
      source === 'react/compiler-runtime' &&
      !fs.existsSync(
        path.join(
          reactBuildsDir,
          'react/cjs/react-compiler-runtime.production.js',
        ),
      )
    ) {
      return path.join(__dirname, 'compiler-runtime-shim.js')
    }
    const m = /^(react|react-dom|scheduler)(?:\/(.+))?$/.exec(source)
    if (!m) return
    const file = path.join(reactBuildsDir, m[1], `${m[2] ?? 'index'}.js`)
    if (fs.existsSync(file)) return file
    throw new Error(`No vendored file for ${source}`)
  },
}

async function main() {
  if (!fs.existsSync(path.join(reactBuildsDir, 'react-dom/client.js'))) {
    throw new Error(`${reactBuildsDir} has no react-dom/client.js`)
  }
  fs.removeSync(outDir)
  const plain = arms.filter((a) => !a.endsWith('-rc'))
  const compiled = arms.filter((a) => a.endsWith('-rc'))
  const pass = (list: string[], compiler: boolean) =>
    build({
      configFile: false,
      root: repoRoot,
      logLevel: 'warn',
      define: { 'process.env.NODE_ENV': JSON.stringify('production') },
      plugins: [
        resolvePlugin,
        ...(compiler ? [reactCompilerPlugin(appDir)] : []),
        ...(reactInstrument ? [reactInstrumentPlugin(reactInstrument)] : []),
      ],
      build: {
        outDir,
        emptyOutDir: false,
        sourcemap: false,
        minify: false,
        rollupOptions: {
          input: Object.fromEntries(
            list.map((a) => [
              a,
              path.join(appDir, 'arms', `${a.replace(/-rc$/, '')}.tsx`),
            ]),
          ),
          output: {
            format: 'esm',
            entryFileNames: '[name].js',
            chunkFileNames: compiler ? 'rc-[name].js' : '[name].js',
          },
        },
      },
    })
  if (plain.length) await pass(plain, false)
  if (compiled.length) await pass(compiled, true)
  const hook =
    (reactInstrument ? runtimeSource() + '\n' : '') +
    fs.readFileSync(path.join(appDir, 'countHook.js'), 'utf8')
  const html = fs
    .readFileSync(path.join(appDir, 'index.html'), 'utf8')
    .replace('/*COUNT_HOOK*/', hook)
  fs.writeFileSync(path.join(outDir, 'index.html'), html)
  const bundles = fs.readdirSync(outDir)
  console.log(`built ${outDir}: ${bundles.join(', ')}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
