// Usage: bun scripts/run-rounds.ts <outDir> <rounds> <lengthSec> [options] <scenario[:sec]...>
//   --versions a,b,c   versions to run (folder names under dist/); default 9.3.0,9.2.0-signals-selectors
//   --lock-dir <dir>   write <dir>/BENCH_RUNNING while running, and wait for
//                      <dir>/TESTS_RUNNING to disappear before each run
// Runs from the benchmarks checkout root. Version order rotates per round, so
// over N rounds each of N versions runs in each position once.
// Saves <scenario>_<version>_r<N>.json (and .cpuprofile) into outDir.
import { $ } from 'bun'
import fs from 'fs'
import path from 'path'

const args = process.argv.slice(2)
const takeOption = (name: string) => {
  const i = args.indexOf(name)
  if (i < 0) return undefined
  const [, value] = args.splice(i, 2)
  return value
}
const versions = (takeOption('--versions') ?? '9.3.0,9.2.0-signals-selectors').split(',')
const lockDir = takeOption('--lock-dir')
const [outDir, roundsStr, lengthStr, ...scenarioArgs] = args
const rounds = Number(roundsStr)
if (rounds % versions.length)
  console.error(`warning: ${rounds} rounds don't balance ${versions.length} versions' order`)
const scenarios = scenarioArgs.map((s) => {
  const [name, sec] = s.split(':')
  return { name, sec: sec ?? lengthStr }
})
const W = process.cwd()
fs.mkdirSync(outDir, { recursive: true })

const benchLock = lockDir && path.join(lockDir, 'BENCH_RUNNING')
const testsLock = lockDir && path.join(lockDir, 'TESTS_RUNNING')
const describe = `run-rounds ${outDir} rounds=${rounds} versions=${versions.join(',')} scenarios=${scenarioArgs.join(' ')}`

async function waitForTests() {
  if (!testsLock) return
  while (fs.existsSync(testsLock)) {
    console.log('waiting for TESTS_RUNNING to clear')
    await Bun.sleep(15000)
  }
}

try {
  for (let r = 1; r <= rounds; r++) {
    const order = versions.map((_, i) => versions[(i + r - 1) % versions.length])
    for (const { name: scenario, sec } of scenarios) {
      for (const version of order) {
        await waitForTests()
        if (benchLock) {
          fs.writeFileSync(
            benchLock,
            `${describe}\nstarted ${new Date().toISOString()}\ncurrent ${scenario} ${version} r${r}\n`,
          )
        }
        const res =
          await $`pnpm -s start --json --profile --save-profiles -l ${sec} -s ${scenario} -v ${version}`
            .cwd(W)
            .quiet()
            .nothrow()
        const text = res.stdout.toString()
        const start = text.indexOf('{\n')
        if (res.exitCode !== 0 || start < 0) {
          console.error(`FAILED ${scenario} ${version} r${r}\n${text}\n${res.stderr}`)
          continue
        }
        const json = JSON.parse(text.slice(start))
        const result = json[scenario]?.[version]
        if (!result) {
          console.error(`MISSING ${scenario} ${version} r${r} (not built?)`)
          continue
        }
        const tag = `${scenario}_${version}_r${r}`
        fs.writeFileSync(
          path.join(outDir, `${tag}.json`),
          JSON.stringify(result, null, 2),
        )
        const prof = path.join(W, 'profiles', `${scenario}_${version}.cpuprofile`)
        if (fs.existsSync(prof)) fs.copyFileSync(prof, path.join(outDir, `${tag}.cpuprofile`))
        console.log(`done ${tag}`)
      }
    }
  }
} finally {
  if (benchLock && fs.existsSync(benchLock)) fs.unlinkSync(benchLock)
}
console.log('all done')
