#!/usr/bin/env bun
/**
 * Coordinates CPU-heavy work between sessions running in different worktrees
 * of this repo, and records the conditions of every run.
 *
 *   bun scripts/bench-lock/index.ts bench [options] [--] <command...>
 *   bun scripts/bench-lock/index.ts tests [options] [--] <command...>
 *   bun scripts/bench-lock/index.ts count [options] [--] <command...>
 *   bun scripts/bench-lock/index.ts status
 *   bun scripts/bench-lock/index.ts history [n]
 *   bun scripts/bench-lock/index.ts clear <id> [--force]
 *
 * See the "Running alongside other sessions" section of README.md.
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import {
  type Entry,
  type EntryState,
  type Kind,
  HEARTBEAT_MS,
  KINDS,
  LockStore,
  fmtDuration,
  hostId,
  parseKind,
  resolveLegacyDir,
  resolveLockDir,
} from './lock.ts'
import {
  type Conditions,
  conditionChanges,
  gitInfo,
  readConditions,
  timedRunProblems,
} from './conditions.ts'

const USAGE = `usage:
  bench-lock <${KINDS.join('|')}> [options] [--] <command...>
  bench-lock status
  bench-lock power [--json]   power and CPU state; exits 75 if a bench run
                              would be refused
  bench-lock history [n]
  bench-lock clear <id> [--force]

options for runs:
  --label <text>     name recorded with the run
  --affinity <cpus>  pin the command (and everything it starts) to logical
                     CPUs, e.g. 0-7 or 0,2,4,6
  --allow-noisy      run a timed (bench) command even when not on AC power
                     in a performance power mode
  --timeout <min>    give up waiting for the lock after this many minutes
  --log              also copy the command's output to .bench-lock/logs/<id>.log
`

const EXIT_NOISY = 75
const EXIT_TIMEOUT = 76

interface RunOptions {
  kind: Kind
  command: string[]
  label?: string
  affinity?: number[]
  allowNoisy: boolean
  timeoutMin?: number
  log: boolean
}

function fail(message: string, code = 2): never {
  process.stderr.write(`bench-lock: ${message}\n`)
  process.exit(code)
}

export function parseCpuList(text: string) {
  const cpus = new Set<number>()
  for (const part of text.split(',')) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim())
    if (!m) throw new Error(`bad CPU list "${text}"`)
    const lo = Number(m[1])
    const hi = m[2] === undefined ? lo : Number(m[2])
    if (hi < lo) throw new Error(`bad CPU range "${part}"`)
    for (let c = lo; c <= hi; c++) cpus.add(c)
  }
  return [...cpus].sort((a, b) => a - b)
}

function parseRunArgs(kind: Kind, args: string[]): RunOptions {
  const opts: RunOptions = { kind, command: [], allowNoisy: false, log: false }
  let i = 0
  for (; i < args.length; i++) {
    const a = args[i]
    if (a === '--') {
      i++
      break
    }
    if (!a.startsWith('--')) break
    const value = () => {
      const v = args[++i]
      if (v === undefined) fail(`${a} needs a value`)
      return v
    }
    if (a === '--label') opts.label = value()
    else if (a === '--affinity') {
      try {
        opts.affinity = parseCpuList(value())
      } catch (e) {
        fail((e as Error).message)
      }
    } else if (a === '--allow-noisy') opts.allowNoisy = true
    else if (a === '--timeout') opts.timeoutMin = Number(value())
    else if (a === '--log') opts.log = true
    else fail(`unknown option ${a}\n${USAGE}`)
  }
  opts.command = args.slice(i)
  if (opts.command.length === 0) fail(`no command given\n${USAGE}`)
  return opts
}

const quote = (arg: string) =>
  /^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`

const clock = (iso: string) => new Date(iso).toLocaleTimeString()

/** `relative: false` leaves out the "(5m ago)" part, so the text stays the same across polls. */
function describe(e: EntryState, relative = true) {
  const started = Date.parse(e.startedAt)
  const since = Number.isNaN(started)
    ? e.startedAt
    : relative
      ? `${clock(e.startedAt)} (${fmtDuration(Date.now() - started)} ago)`
      : new Date(started).toISOString()
  const where = e.legacy
    ? 'old withlock.sh lock'
    : `pid ${e.pid}, ${path.basename(e.cwd)}`
  const label = e.label ? ` [${e.label}]` : ''
  return `${e.kind}${label} since ${since}, ${where}: ${e.command}`
}

/** Sets the CPU affinity of this process so the command inherits it. Returns the platform method. */
function applyAffinity(cpus: number[], command: string[]) {
  if (process.platform === 'win32') {
    const mask = cpus.reduce((m, c) => m | (1n << BigInt(c)), 0n)
    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `(Get-Process -Id ${process.pid}).ProcessorAffinity = [IntPtr]${mask}`,
      ],
      { stdio: ['ignore', 'ignore', 'inherit'] },
    )
    return { command, method: `ProcessorAffinity=0x${mask.toString(16)}` }
  }
  return {
    command: ['taskset', '-c', cpus.join(','), ...command],
    method: `taskset -c ${cpus.join(',')}`,
  }
}

function killTree(pid: number, signal: NodeJS.Signals) {
  try {
    if (process.platform === 'win32')
      execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: 'ignore',
      })
    else process.kill(-pid, signal)
  } catch {
    // Already gone.
  }
}

interface RunRecord {
  id: string
  kind: Kind
  label?: string
  command: string
  cwd: string
  host: string
  pid: number
  status: 'running' | 'done' | 'refused' | 'interrupted'
  git: ReturnType<typeof gitInfo>
  queuedAt: string
  acquiredAt?: string
  endedAt?: string
  waitMs?: number
  durationMs?: number
  exitCode?: number | null
  signal?: string
  affinity?: { cpus: number[]; method: string }
  conditionsStart?: Conditions
  conditionsEnd?: Conditions
  waitedFor: string[]
  otherHoldersAtStart: string[]
  otherHoldersDuring: string[]
  staleRemoved: string[]
  warnings: string[]
  logFile?: string
}

async function run(opts: RunOptions) {
  const store = new LockStore(resolveLockDir(), resolveLegacyDir())
  const now = new Date()
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\..*/, '')
  const commandText = opts.command.map(quote).join(' ')
  const entry: Entry = {
    id: `${opts.kind}-${stamp}-${process.pid}`,
    kind: opts.kind,
    pid: process.pid,
    host: hostId(),
    startedAt: now.toISOString(),
    command: commandText,
    cwd: process.cwd(),
    label: opts.label,
  }
  const record: RunRecord = {
    id: entry.id,
    kind: entry.kind,
    label: entry.label,
    command: commandText,
    cwd: entry.cwd,
    host: entry.host,
    pid: entry.pid,
    status: 'running',
    git: gitInfo(entry.cwd),
    queuedAt: entry.startedAt,
    waitedFor: [],
    otherHoldersAtStart: [],
    otherHoldersDuring: [],
    staleRemoved: [],
    warnings: [],
  }
  const dayDir = path.join(store.runsDir, entry.startedAt.slice(0, 10))
  fs.mkdirSync(dayDir, { recursive: true })
  const recordFile = path.join(dayDir, `${entry.id}.json`)
  const saveRecord = () =>
    fs.writeFileSync(recordFile, JSON.stringify(record, null, 2))

  if (opts.kind === 'bench' && !opts.allowNoisy) {
    const problems = timedRunProblems(readConditions())
    if (problems.length)
      process.stderr.write(
        `bench-lock: warning, timed run conditions are bad right now (${problems.join('; ')}). They are checked again once the lock is free.\n`,
      )
  }

  let state: 'waiting' | 'holding' | 'done' = 'waiting'
  let child: ReturnType<typeof Bun.spawn> | undefined
  let interrupted: NodeJS.Signals | undefined
  const queueFile = store.enqueue(entry)

  const cleanup = () => {
    if (state === 'waiting') store.leaveQueue(queueFile)
    if (state === 'holding') store.release(entry)
    state = 'done'
  }
  process.on('exit', cleanup)
  const onSignal = (signal: NodeJS.Signals) => {
    if (interrupted) return
    interrupted = signal
    store.event(`${entry.id} got ${signal} while ${state}`)
    if (child) killTree(child.pid, signal)
    else {
      cleanup()
      record.status = 'interrupted'
      record.signal = signal
      record.endedAt = new Date().toISOString()
      saveRecord()
      process.exit(signal === 'SIGINT' ? 130 : 143)
    }
  }
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
    process.on(s, onSignal)

  // Wait for the lock.
  const waitStart = Date.now()
  let lastReport = ''
  let lastReportAt = 0
  for (;;) {
    const result = store.tryAcquire(entry, queueFile)
    record.staleRemoved.push(...result.snapshot.pruned)
    for (const p of result.snapshot.pruned)
      process.stderr.write(`bench-lock: ${p}\n`)
    if (result.ok) {
      record.otherHoldersAtStart = result.snapshot.holders
        .filter((h) => h.id !== entry.id)
        .map((h) => describe(h, false))
      break
    }
    const blockers = [
      ...result.blockingHolders.map((h) => ['held', h] as const),
      ...result.blockingWaiters.map((w) => ['queued ahead', w] as const),
    ]
    const stable = blockers.map(([how, e]) => `${how}: ${describe(e, false)}`)
    for (const s of stable)
      if (!record.waitedFor.includes(s)) record.waitedFor.push(s)
    const report = stable.join('\n')
    if (report !== lastReport || Date.now() - lastReportAt > 60_000) {
      const lines = blockers.map(([how, e]) => `  ${how}: ${describe(e)}`)
      process.stderr.write(
        `bench-lock: waiting ${fmtDuration(Date.now() - waitStart)} for ${opts.kind}:\n${lines.join('\n')}\n`,
      )
      lastReport = report
      lastReportAt = Date.now()
    }
    if (
      opts.timeoutMin !== undefined &&
      Date.now() - waitStart > opts.timeoutMin * 60_000
    ) {
      cleanup()
      fail(`gave up after waiting ${opts.timeoutMin} min`, EXIT_TIMEOUT)
    }
    store.touch(queueFile)
    await Bun.sleep(2_000)
  }
  state = 'holding'
  record.acquiredAt = new Date().toISOString()
  record.waitMs = Date.now() - waitStart
  if (record.waitMs > 2_000)
    process.stderr.write(
      `bench-lock: got ${opts.kind} lock after ${fmtDuration(record.waitMs)}\n`,
    )

  record.conditionsStart = readConditions()
  if (opts.kind === 'bench') {
    const problems = timedRunProblems(record.conditionsStart)
    if (problems.length && !opts.allowNoisy) {
      record.status = 'refused'
      record.warnings.push(...problems)
      record.endedAt = new Date().toISOString()
      saveRecord()
      cleanup()
      fail(
        `refusing timed run: ${problems.join('; ')}. Switch to the performance power mode on AC, or pass --allow-noisy.`,
        EXIT_NOISY,
      )
    }
    if (problems.length)
      record.warnings.push(
        ...problems.map((p) => `ran with --allow-noisy: ${p}`),
      )
  }

  let command = opts.command
  if (opts.affinity) {
    const applied = applyAffinity(opts.affinity, command)
    command = applied.command
    record.affinity = { cpus: opts.affinity, method: applied.method }
  }
  // One argument is a shell command line; several are an argv.
  if (command.length === 1) command = ['bash', '-c', command[0]]

  if (opts.log) record.logFile = path.join(store.logsDir, `${entry.id}.log`)
  saveRecord()

  const heartbeat = setInterval(() => {
    if (!store.heartbeatHolder(entry))
      record.warnings.push(
        `${new Date().toISOString()} another process removed this lock as stale; it was written again`,
      )
    for (const h of store.snapshot(false).holders) {
      if (h.id === entry.id) continue
      const d = describe(h, false)
      if (
        !record.otherHoldersAtStart.includes(d) &&
        !record.otherHoldersDuring.includes(d)
      )
        record.otherHoldersDuring.push(d)
    }
  }, HEARTBEAT_MS)

  const piped = opts.log
  child = Bun.spawn(command, {
    stdio: ['inherit', piped ? 'pipe' : 'inherit', piped ? 'pipe' : 'inherit'],
    // Its own process group on Linux, so a signal can reach everything it started.
    detached: process.platform !== 'win32',
  })
  entry.childPid = child.pid
  store.updateHolder(entry)
  if (piped && record.logFile) {
    const log = fs.createWriteStream(record.logFile)
    const pump = async (
      stream: ReadableStream<Uint8Array>,
      out: NodeJS.WriteStream,
    ) => {
      for await (const chunk of stream) {
        out.write(chunk)
        log.write(chunk)
      }
    }
    await Promise.all([
      pump(child.stdout as ReadableStream<Uint8Array>, process.stdout),
      pump(child.stderr as ReadableStream<Uint8Array>, process.stderr),
    ])
    log.end()
  }
  const exitCode = await child.exited
  clearInterval(heartbeat)

  record.conditionsEnd = readConditions()
  const changes = conditionChanges(record.conditionsStart, record.conditionsEnd)
  if (changes.length) {
    record.warnings.push(
      `conditions changed during the run: ${changes.join(', ')}`,
    )
    process.stderr.write(
      `bench-lock: warning, conditions changed during the run: ${changes.join(', ')}\n`,
    )
  }
  record.endedAt = new Date().toISOString()
  record.durationMs = Date.parse(record.endedAt) - Date.parse(record.acquiredAt)
  record.exitCode = exitCode
  record.status = interrupted ? 'interrupted' : 'done'
  if (interrupted) record.signal = interrupted
  cleanup()
  saveRecord()
  fs.appendFileSync(
    store.runsFile,
    JSON.stringify({
      id: record.id,
      kind: record.kind,
      label: record.label,
      status: record.status,
      exitCode,
      queuedAt: record.queuedAt,
      waitMs: record.waitMs,
      durationMs: record.durationMs,
      sha: record.git.sha,
      worktree: record.git.worktree && path.basename(record.git.worktree),
      powerScheme: record.conditionsStart.powerScheme,
      onAC: record.conditionsStart.onAC,
      others:
        record.otherHoldersAtStart.length + record.otherHoldersDuring.length,
      warnings: record.warnings.length,
      command: record.command,
    }) + '\n',
  )
  if (interrupted) process.exit(interrupted === 'SIGINT' ? 130 : 143)
  process.exit(exitCode)
}

function status() {
  const store = new LockStore(resolveLockDir(), resolveLegacyDir())
  const snap = store.withMutex(() => store.snapshot(true))
  console.log(`lock folder: ${store.dir}`)
  for (const p of snap.pruned) console.log(`  ${p}`)
  console.log(snap.holders.length ? 'held:' : 'held: nothing')
  for (const h of snap.holders) console.log(`  ${describe(h)}  (id ${h.id})`)
  console.log(snap.queue.length ? 'queued (in order):' : 'queued: nobody')
  snap.queue.forEach((q, i) =>
    console.log(`  ${i + 1}. ${describe(q)}  (id ${q.id})`),
  )
  const c = readConditions()
  const problems = timedRunProblems(c)
  console.log(
    `power: ${c.powerScheme ?? 'unknown'}, ${c.onAC === undefined ? 'AC unknown' : c.onAC ? 'on AC' : 'on battery'}` +
      (problems.length
        ? `  (timed runs would be refused: ${problems.join('; ')})`
        : ''),
  )
}

function power(json: boolean) {
  const c = readConditions()
  const problems = timedRunProblems(c)
  if (json) {
    console.log(
      JSON.stringify(
        { ...c, okForTimedRuns: !problems.length, problems },
        null,
        2,
      ),
    )
  } else {
    const rows: [string, unknown][] = [
      ['power scheme', c.powerScheme],
      ['power mode overlay', c.powerModeOverlayGuid],
      ['on AC', c.onAC],
      ['battery %', c.batteryPercent],
      ['governor', c.governor],
      ['platform profile', c.platformProfile],
      ['CPU', `${c.cpuModel} (${c.logicalCpus} logical)`],
      ['load (1 min)', c.loadAvg1m],
    ]
    for (const [name, value] of rows)
      if (value !== undefined) console.log(`${name.padEnd(19)}${value}`)
    for (const e of c.errors) console.log(`could not read: ${e}`)
    console.log(
      problems.length
        ? `timed runs would be refused: ${problems.join('; ')}`
        : 'ok for timed runs',
    )
  }
  if (problems.length) process.exitCode = EXIT_NOISY
}

function history(n: number) {
  const store = new LockStore(resolveLockDir(), resolveLegacyDir())
  if (!fs.existsSync(store.runsFile)) return console.log('no runs recorded yet')
  const lines = fs
    .readFileSync(store.runsFile, 'utf8')
    .trim()
    .split('\n')
    .slice(-n)
  for (const line of lines) {
    const r = JSON.parse(line) as {
      id: string
      status: string
      exitCode: number | null
      waitMs?: number
      durationMs?: number
      powerScheme?: string
      onAC?: boolean
      others: number
      warnings: number
      worktree?: string
      command: string
    }
    console.log(
      `${r.id}  ${r.status} exit=${r.exitCode}  wait ${fmtDuration(r.waitMs ?? 0)} run ${fmtDuration(r.durationMs ?? 0)}  ` +
        `${r.powerScheme ?? '?'}${r.onAC === false ? ' BATTERY' : ''}  others=${r.others} warnings=${r.warnings}  ${r.worktree ?? ''}: ${r.command}`,
    )
  }
}

function clear(id: string, force: boolean) {
  const store = new LockStore(resolveLockDir(), resolveLegacyDir())
  store.withMutex(() => {
    const snap = store.snapshot(false)
    const target = [...snap.holders, ...snap.queue].find((e) => e.id === id)
    if (!target) fail(`no holder or waiter with id ${id}`)
    if (target.legacy)
      fail(
        'that is an old withlock.sh lock file; this script never removes those',
      )
    if (target.host === store.host && store.isAlive(target.pid) && !force)
      fail(
        `pid ${target.pid} is still running; pass --force to remove its entry anyway`,
      )
    fs.rmSync(target.file, { force: true })
    store.event(`cleared ${target.id} by hand${force ? ' (--force)' : ''}`)
    console.log(`removed ${describe(target)}`)
  })
}

if (import.meta.main) {
  const [sub, ...rest] = process.argv.slice(2)
  const kind = sub === undefined ? undefined : parseKind(sub)
  if (kind) await run(parseRunArgs(kind, rest))
  else if (sub === 'status') status()
  else if (sub === 'power') power(rest.includes('--json'))
  else if (sub === 'history') history(Number(rest[0] ?? 20))
  else if (sub === 'clear' && rest[0]) clear(rest[0], rest.includes('--force'))
  else
    fail(
      USAGE.trimEnd(),
      sub === undefined || sub === '--help' || sub === '-h' ? 0 : 2,
    )
}
