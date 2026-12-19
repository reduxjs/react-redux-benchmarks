// Entry point for the cost-model harness: `pnpm costmodel <command>`.
//
//   run <plan> [--steps build,count,laws,time,fit] [--rounds 3] [--only cfgA,cfgB]
//              [--cpuprofile] [--trace] [--out <dir>] [--keep-going]
//   libs [status]                     which library builds are present and valid
//   libs fetch [name...]              install the npm libraries
//   libs import <name> <folder> [--update]
//   list                              plans and existing runs
//   save <run>                        copy <run>/fit.md into costmodel/results/
//
// `run` executes the steps in order, each under scripts/bench-lock with the lock kind the
// step needs (build and count wait for timed runs, time takes the whole machine), writes
// each step's output to <out>/<step>.log, and records the git state, plan and library
// hashes in <out>/meta.json. <out> defaults to <runsDir>/<plan name>.
import { execFileSync, spawn } from 'node:child_process'
import fs from 'fs-extra'
import path from 'node:path'
import { describeLibs, fetchNpm, importLib, readManifest, status } from './libs'
import {
  benchLockScript,
  distDirFor,
  plansDir,
  repoRoot,
  resolvePlan,
  resolveRunDir,
  resultsDir,
  runsDir,
} from './paths'

const [command, ...rest] = process.argv.slice(2)
const flag = (name: string) => {
  const i = rest.indexOf(`--${name}`)
  return i >= 0 ? rest[i + 1] : undefined
}
const has = (name: string) => rest.includes(`--${name}`)
const positional = rest.filter(
  (a, i) =>
    !a.startsWith('--') && !rest[i - 1]?.match(/^--(steps|rounds|only|out)$/),
)

type LockKind = 'bench' | 'count' | 'none'
const stepLock: Record<string, LockKind> = {
  build: 'count',
  count: 'count',
  laws: 'none',
  time: 'bench',
  fit: 'none',
}
const allSteps = ['build', 'count', 'laws', 'time', 'fit']

function git(args: string[]) {
  try {
    return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}

/** Runs one command, optionally under the bench lock, teeing output to the console and a log file. */
function runStep(
  kind: LockKind,
  label: string,
  cmd: string[],
  logFile: string,
  stdoutFile?: string,
) {
  const full =
    kind === 'none'
      ? cmd
      : ['bun', benchLockScript, kind, '--label', label, '--', ...cmd]
  const log = fs.createWriteStream(logFile)
  const out = stdoutFile ? fs.createWriteStream(stdoutFile) : undefined
  return new Promise<number>((resolve) => {
    const child = spawn(full[0], full.slice(1), {
      cwd: repoRoot,
      shell: process.platform === 'win32',
    })
    child.stdout.on('data', (d) => {
      ;(out ?? log).write(d)
      if (!out) process.stdout.write(d)
    })
    child.stderr.on('data', (d) => {
      log.write(d)
      process.stderr.write(d)
    })
    child.on('close', (code) => {
      log.end()
      out?.end()
      resolve(code ?? 1)
    })
  })
}

async function run() {
  const planArg = positional[0]
  if (!planArg)
    throw new Error('usage: pnpm costmodel run <plan> [--steps ...]')
  const { file: planFile, name } = resolvePlan(planArg)
  const plan = fs.readJsonSync(planFile) as { arms: string[]; react?: string }
  const out = flag('out') ? path.resolve(flag('out')!) : resolveRunDir(name)
  const steps = (flag('steps') ?? allSteps.join(',')).split(',')
  for (const s of steps)
    if (!allSteps.includes(s)) throw new Error(`unknown step ${s}`)
  const dist = distDirFor(name)
  const tsx = (script: string, ...args: string[]) => [
    'pnpm',
    'exec',
    'tsx',
    `costmodel/scripts/${script}`,
    ...args,
  ]
  const passThrough = (names: string[]) =>
    names.flatMap((n) =>
      flag(n) !== undefined ? [`--${n}`, flag(n)!] : has(n) ? [`--${n}`] : [],
    )

  fs.ensureDirSync(out)
  fs.copyFileSync(planFile, path.join(out, 'plan.json'))
  const metaFile = path.join(out, 'meta.json')
  const meta = fs.existsSync(metaFile)
    ? fs.readJsonSync(metaFile)
    : { steps: [] }
  const reactLib = plan.react ?? 'react-38728'
  const libNames = [
    reactLib,
    ...(plan.arms.some((a) => a.startsWith('rr-signals'))
      ? ['rr-signals-363e722']
      : []),
  ]
  Object.assign(meta, {
    plan: name,
    git: {
      sha: git(['rev-parse', 'HEAD']),
      branch: git(['branch', '--show-current']),
      dirty: git(['status', '--porcelain']) !== '',
    },
    libs: describeLibs(libNames.filter((n) => n in readManifest())),
  })

  for (const step of steps) {
    if (step === 'fit' && !fs.existsSync(path.join(out, 'time.jsonl'))) {
      console.log('\n== fit: skipped, no time.jsonl (run the time step first)')
      continue
    }
    const label = `costmodel:${name}:${step}`
    const logFile = path.join(out, `${step}.log`)
    let cmd: string[]
    let stdoutFile: string | undefined
    if (step === 'build')
      cmd = tsx('build.ts', '--plan', planFile, '--out', dist)
    else if (step === 'count') {
      fs.removeSync(path.join(out, 'counts.jsonl'))
      cmd = tsx(
        'run.ts',
        '--plan',
        planFile,
        '--out',
        out,
        '--dist',
        dist,
        '--mode',
        'count',
        ...passThrough(['only']),
      )
    } else if (step === 'laws') cmd = tsx('laws.ts', out)
    else if (step === 'time') {
      fs.removeSync(path.join(out, 'time.jsonl'))
      fs.removeSync(path.join(out, 'profiles'))
      cmd = tsx(
        'run.ts',
        '--plan',
        planFile,
        '--out',
        out,
        '--dist',
        dist,
        '--mode',
        'time',
        ...passThrough(['rounds', 'only', 'cpuprofile', 'trace']),
      )
    } else {
      cmd = tsx(
        'fit.ts',
        out,
        '--plan',
        planFile,
        '--json',
        path.join(out, 'coef.json'),
      )
      stdoutFile = path.join(out, 'fit.md')
    }
    console.log(
      `\n== ${step}${stepLock[step] === 'none' ? '' : ` (${stepLock[step]} lock)`}: ${logFile}`,
    )
    const started = new Date()
    const code = await runStep(stepLock[step], label, cmd, logFile, stdoutFile)
    meta.steps.push({
      step,
      exit: code,
      startedAt: started.toISOString(),
      seconds: (Date.now() - started.getTime()) / 1000,
    })
    fs.writeJsonSync(metaFile, meta, { spaces: 2 })
    if (code !== 0) {
      const msg =
        code === 75
          ? 'bench lock refused: not on AC power with the Performance scheme'
          : `exit ${code}`
      console.error(`${step} failed (${msg}); see ${logFile}`)
      if (!has('keep-going') || code === 75) process.exit(code)
    }
  }
  console.log(`\nrun folder: ${out}`)
}

function list() {
  const plans = fs
    .readdirSync(plansDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => f.replace(/\.json$/, ''))
  const runs = fs.existsSync(runsDir)
    ? fs
        .readdirSync(runsDir)
        .filter((d) => fs.statSync(path.join(runsDir, d)).isDirectory())
    : []
  const describe = (r: string) => {
    const dir = path.join(runsDir, r)
    const files = ['counts.jsonl', 'time.jsonl', 'fit.md'].filter((f) =>
      fs.existsSync(path.join(dir, f)),
    )
    return `  ${r.padEnd(18)} ${files.join(' ')}`
  }
  return `plans (${plansDir}):\n  ${plans.join(' ')}\n\nruns (${runsDir}):\n${runs.map(describe).join('\n')}`
}

function save() {
  const dir = resolveRunDir(positional[0] ?? '')
  const name = path.basename(dir)
  const fit = path.join(dir, 'fit.md')
  if (!fs.existsSync(fit))
    throw new Error(`${fit} does not exist; run the fit step first`)
  const target = path.join(resultsDir, `${name}-fit.md`)
  fs.copyFileSync(fit, target)
  return `saved ${target}`
}

async function main() {
  if (command === 'run') return run()
  if (command === 'list') return console.log(list())
  if (command === 'save') return console.log(save())
  if (command === 'libs') {
    const [sub, ...names] = positional
    if (!sub || sub === 'status') return console.log(status())
    if (sub === 'fetch') {
      const targets = names.length ? names : Object.keys(readManifest())
      for (const n of targets) console.log(fetchNpm(n))
      return
    }
    if (sub === 'import')
      return console.log(
        importLib(names[0], path.resolve(names[1]), has('update')),
      )
  }
  console.log(
    fs
      .readFileSync(__filename, 'utf8')
      .split('\n')
      .filter((l) => l.startsWith('//'))
      .slice(0, 13)
      .join('\n'),
  )
  process.exit(command ? 1 : 0)
}

main().catch((e) => {
  console.error((e as Error).message)
  process.exit(1)
})
