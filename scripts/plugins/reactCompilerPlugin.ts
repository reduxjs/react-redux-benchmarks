import type { Plugin } from 'vite'
import { transformAsync } from '@babel/core'
import path from 'path'

// Runs babel-plugin-react-compiler over the benchmark's own source (scenarios
// and src/common), never node_modules. Both the react-redux arm and the
// use-store arm go through it, so the compiler is held constant and only the
// state library differs.
export const compilerStats = { files: 0, success: 0, failed: 0, failures: [] as string[] }

export function reactCompilerPlugin(): Plugin {
  return {
    name: 'react-compiler',
    enforce: 'pre',
    async transform(code, id) {
      const file = id.split('?')[0]
      if (file.includes('/node_modules/')) return
      if (!/\/src\/.*\.(tsx|jsx|ts|js)$/.test(file)) return
      if (!/\.(tsx|jsx)$/.test(file) && !code.includes('react')) return
      const isTS = /\.tsx?$/.test(file)
      compilerStats.files++
      const result = await transformAsync(code, {
        filename: file,
        babelrc: false,
        configFile: false,
        sourceMaps: false,
        parserOpts: {
          plugins: isTS ? ['typescript', 'jsx'] : ['jsx'],
        },
        plugins: [
          [
            // The vendored compiler (see .react-builds/README.md). Set
            // BENCH_COMPILER to the path of another build to compare.
            process.env.BENCH_COMPILER ||
              path.join(__dirname, '../../.react-builds/babel-plugin-react-compiler'),
            {
              target: '19',
              environment: {
                // Gives each element in a .map() its own memoized component,
                // so unchanged list rows bail out without React.memo. On for
                // every arm; BENCH_JSX_OUTLINING=0 turns it off.
                enableJsxOutlining: process.env.BENCH_JSX_OUTLINING !== '0',
              },
              logger: {
                logEvent(filename: string | null, event: any) {
                  if (event.kind === 'CompileSuccess') compilerStats.success++
                  if (
                    event.kind === 'CompileError' ||
                    event.kind === 'CompileDiagnostic' ||
                    event.kind === 'PipelineError'
                  ) {
                    compilerStats.failed++
                    const detail =
                      event.detail?.reason ??
                      event.detail?.options?.reason ??
                      event.data ??
                      ''
                    compilerStats.failures.push(
                      `${filename?.split('/src/')[1]} ${event.fnName ?? ''}: ${String(detail).slice(0, 160)}`,
                    )
                  }
                },
              },
            },
          ],
        ],
      })
      return result?.code ? { code: result.code, map: null } : undefined
    },
  }
}
