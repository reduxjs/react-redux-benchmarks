import path from 'path'
import { transformSync } from 'oxc-transform-react'
import type { Plugin } from 'vite'

/**
 * Runs the Rust port of the React Compiler (oxc-transform-react) on harness
 * source under `srcDir` before Vite's TS/JSX transform. Library code is left
 * alone. Prints compiled and bailed-out function counts so a build where the
 * compiler did nothing is visible.
 */
export function reactCompilerPlugin(srcDir: string): Plugin {
  const src = path.resolve(srcDir).replace(/\\/g, '/')
  const outcomes: Record<string, number> = {}
  const bailouts: string[] = []
  return {
    name: 'react-compiler-oxc',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0].replace(/\\/g, '/')
      if (!file.startsWith(src) || !/\.[jt]sx?$/.test(file)) return
      const lang = file.slice(file.lastIndexOf('.') + 1) as
        | 'js'
        | 'jsx'
        | 'ts'
        | 'tsx'
      const result = transformSync(file, code, {
        lang,
        sourceType: 'module',
        jsx: 'preserve',
        reactCompiler: {
          target: '19',
          panicThreshold: 'none',
          reportCompilationOutcomes: true,
          sources: [src],
        },
      })
      if (result.fatal) {
        throw new Error(
          `React Compiler failed on ${file}:\n${result.errors
            .map((e) => e.codeframe ?? e.message)
            .join('\n')}`,
        )
      }
      for (const outcome of result.compilationOutcomes ?? []) {
        const key = `${path.relative(src, file)} ${outcome.kind}`
        outcomes[key] = (outcomes[key] ?? 0) + 1
        if (outcome.kind === 'bailout') {
          bailouts.push(
            `${path.relative(src, file)}@${outcome.start}: ${outcome.reason}`,
          )
        }
      }
      return { code: result.code, map: null }
    },
    buildEnd() {
      console.log(`[react-compiler] ${JSON.stringify(outcomes)}`)
      for (const b of bailouts) console.log(`  bailout ${b}`)
    },
  }
}
