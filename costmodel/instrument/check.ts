// Usage: pnpm exec tsx costmodel/instrument/check.ts [react-dom cjs file...]
// Instruments each react-dom client build in both modes and compiles the
// result, without a Vite build. Defaults to the installed 19.2.6 production
// and profiling builds plus every vendored costmodel/libs React build.
import fs from 'fs'
import path from 'path'
import { instrumentReactDom } from './plugin'
import { libsDir } from '../scripts/paths'

const reactDomDir = path.dirname(require.resolve('react-dom/package.json'))
const defaults = [
  path.join(reactDomDir, 'cjs/react-dom-client.production.js'),
  path.join(reactDomDir, 'cjs/react-dom-profiling.profiling.js'),
  ...(fs.existsSync(libsDir)
    ? fs
        .readdirSync(libsDir)
        .map((d) =>
          path.join(libsDir, d, 'react-dom/cjs/react-dom-client.production.js'),
        )
        .filter((f) => fs.existsSync(f))
    : []),
]
const files = process.argv.length > 2 ? process.argv.slice(2) : defaults
let failed = 0
for (const file of files) {
  const code = fs.readFileSync(file, 'utf8')
  for (const mode of ['counts', 'phases'] as const) {
    try {
      const result = instrumentReactDom(code, file, mode)
      new Function(result.code)
      console.log(`ok   ${mode.padEnd(6)} ${result.sites} sites  ${file}`)
    } catch (e) {
      failed++
      console.log(`FAIL ${mode.padEnd(6)} ${file}\n     ${String(e)}`)
    }
  }
}
process.exit(failed ? 1 : 0)
