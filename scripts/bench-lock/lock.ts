import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

/**
 * Lock kinds and what each one excludes.
 * - bench: timed runs. Exclusive: nothing else from this lock runs beside it.
 * - tests: heavy test suites and builds. Excludes timed runs and other tests.
 * - count: counter runs, where only deterministic counts matter. Excludes only
 *   timed runs, so several count runs can share the machine with each other
 *   and with tests.
 */
export const KINDS = ['bench', 'tests', 'count'] as const
export type Kind = (typeof KINDS)[number]

const CONFLICTS: Record<Kind, readonly Kind[]> = {
  bench: ['bench', 'tests', 'count'],
  tests: ['bench', 'tests'],
  count: ['bench'],
}

export function conflicts(a: Kind, b: Kind) {
  return CONFLICTS[a].includes(b)
}

export function parseKind(value: string): Kind | undefined {
  const lower = value.toLowerCase()
  return (KINDS as readonly string[]).includes(lower)
    ? (lower as Kind)
    : undefined
}

/** One holder or one waiter, as stored in `holders/` and `queue/`. */
export interface Entry {
  id: string
  kind: Kind
  pid: number
  /** `os.hostname()/process.platform`. WSL and Windows on one laptop differ. */
  host: string
  startedAt: string
  command: string
  cwd: string
  label?: string
  /** Set for entries read from the old withlock.sh lock files. */
  legacy?: boolean
  /**
   * PID of the command a holder started. The lock stays held while it runs,
   * even if the bench-lock process itself was killed without cleanup (on
   * Windows a hard kill does not reach the command).
   */
  childPid?: number
}

export interface EntryState extends Entry {
  /** Last heartbeat (file mtime), ms since epoch. */
  heartbeatMs: number
  file: string
}

/** After this long without a heartbeat, a live PID is checked for reuse. */
export const ALIVE_STALE_MS = 10 * 60_000
/** An entry from another host (WSL vs Windows) is stale after this long without a heartbeat. */
export const FOREIGN_STALE_MS = 2 * 60_000
export const HEARTBEAT_MS = 10_000
const MUTEX_STALE_MS = 30_000

export const hostId = () => `${os.hostname()}/${process.platform}`

export function pidAlive(pid: number) {
  try {
    process.kill(pid, 0)
    return true
  } catch (e) {
    return (e as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/** Start time of a running process in ms, or undefined if it can't be read. */
export function processStartMs(pid: number): number | undefined {
  try {
    if (process.platform === 'linux') {
      // Field 22 of /proc/<pid>/stat is the start time in clock ticks since boot.
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
      const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      const ticks = Number(fields[19])
      const uptime = Number(
        fs.readFileSync('/proc/uptime', 'utf8').split(' ')[0],
      )
      return Date.now() - uptime * 1000 + (ticks / 100) * 1000
    }
    if (process.platform === 'win32') {
      const out = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-Command',
          `(Get-Process -Id ${pid}).StartTime.ToUniversalTime().ToString('o')`,
        ],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
      ).trim()
      const ms = Date.parse(out)
      return Number.isNaN(ms) ? undefined : ms
    }
  } catch {
    return undefined
  }
  return undefined
}

export interface StaleCheck {
  now: number
  host: string
  isAlive: (pid: number) => boolean
  startMs?: (pid: number) => number | undefined
}

/** Returns why an entry is stale, or undefined if it should be treated as live. */
export function staleReason(entry: EntryState, check: StaleCheck) {
  if (entry.legacy) return undefined
  const age = check.now - entry.heartbeatMs
  if (entry.host !== check.host) {
    return age > FOREIGN_STALE_MS
      ? `no heartbeat from ${entry.host} for ${fmtDuration(age)}`
      : undefined
  }
  if (!check.isAlive(entry.pid)) {
    if (entry.childPid !== undefined && check.isAlive(entry.childPid)) {
      const started =
        age > ALIVE_STALE_MS ? check.startMs?.(entry.childPid) : undefined
      if (
        started !== undefined &&
        started > Date.parse(entry.startedAt) + 5_000
      )
        return `pid ${entry.pid} is not running and pid ${entry.childPid} now belongs to another process`
      return undefined
    }
    return entry.childPid === undefined
      ? `pid ${entry.pid} is not running`
      : `pid ${entry.pid} and its command (pid ${entry.childPid}) are not running`
  }
  if (age > ALIVE_STALE_MS) {
    // A quiet heartbeat alone is not enough: the laptop may have slept. Only a
    // process that started after the entry was written proves PID reuse.
    const started = check.startMs?.(entry.pid)
    const written = Date.parse(entry.startedAt)
    if (started !== undefined && started > written + 5_000)
      return `pid ${entry.pid} now belongs to a process started at ${new Date(started).toISOString()}`
  }
  return undefined
}

export interface Snapshot {
  holders: EntryState[]
  queue: EntryState[]
}

/**
 * Decides whether `me` (already in the queue) may take the lock: no live
 * holder conflicts with it, and no conflicting waiter queued before it.
 * The queue order check keeps a timed run from waiting forever behind a
 * stream of count runs.
 */
export function canAcquire(me: Entry, snap: Snapshot) {
  const blockingHolders = snap.holders.filter(
    (h) => h.id !== me.id && conflicts(me.kind, h.kind),
  )
  const myIndex = snap.queue.findIndex((q) => q.id === me.id)
  const earlier = myIndex === -1 ? snap.queue : snap.queue.slice(0, myIndex)
  const blockingWaiters = earlier.filter(
    (q) => q.id !== me.id && conflicts(me.kind, q.kind),
  )
  return {
    ok: blockingHolders.length === 0 && blockingWaiters.length === 0,
    blockingHolders,
    blockingWaiters,
  }
}

export function fmtDuration(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}m`
}

/**
 * Finds the shared lock folder. Every worktree of a repo shares one git
 * common dir, so the folder sits next to it in the main checkout:
 * `<main checkout>/.bench-lock`. The lookup starts from this script's folder,
 * not the caller's cwd, so sessions in other repos that run this script by
 * path share the same lock. `BENCH_LOCK_DIR` overrides it.
 */
export function resolveLockDir(cwd = import.meta.dir) {
  if (process.env.BENCH_LOCK_DIR)
    return path.resolve(process.env.BENCH_LOCK_DIR)
  let common: string
  try {
    common = execFileSync(
      'git',
      ['rev-parse', '--path-format=absolute', '--git-common-dir'],
      { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim()
  } catch {
    throw new Error(
      `bench-lock: ${cwd} is not inside a git checkout; set BENCH_LOCK_DIR`,
    )
  }
  const root = path.basename(common) === '.git' ? path.dirname(common) : common
  return path.join(root, '.bench-lock')
}

/** Old withlock.sh folder, read (never written) so both lock styles see each other's timed runs. */
export function resolveLegacyDir() {
  const env = process.env.BENCH_LOCK_LEGACY_DIR
  if (env !== undefined) return env === '' ? undefined : env
  const fallback = 'D:/tmp/chatbench'
  return process.platform === 'win32' && fs.existsSync(fallback)
    ? fallback
    : undefined
}

export class LockStore {
  readonly holdersDir: string
  readonly queueDir: string
  readonly runsDir: string
  readonly logsDir: string
  readonly mutexDir: string
  readonly eventsFile: string
  readonly runsFile: string

  constructor(
    readonly dir: string,
    readonly legacyDir?: string,
    readonly isAlive: (pid: number) => boolean = pidAlive,
    readonly host = hostId(),
    readonly startMs: (pid: number) => number | undefined = processStartMs,
  ) {
    this.holdersDir = path.join(dir, 'holders')
    this.queueDir = path.join(dir, 'queue')
    this.runsDir = path.join(dir, 'runs')
    this.logsDir = path.join(dir, 'logs')
    this.mutexDir = path.join(dir, 'mutex')
    this.eventsFile = path.join(dir, 'events.log')
    this.runsFile = path.join(dir, 'runs.jsonl')
    for (const d of [
      this.holdersDir,
      this.queueDir,
      this.runsDir,
      this.logsDir,
    ])
      fs.mkdirSync(d, { recursive: true })
    const ignore = path.join(dir, '.gitignore')
    if (!fs.existsSync(ignore)) fs.writeFileSync(ignore, '*\n')
  }

  event(text: string) {
    fs.appendFileSync(
      this.eventsFile,
      `${new Date().toISOString()} pid=${process.pid} ${text}\n`,
    )
  }

  /** Runs `fn` while holding a short mkdir-based mutex over the lock state. */
  withMutex<T>(fn: () => T): T {
    const deadline = Date.now() + 60_000
    const owner = path.join(this.mutexDir, 'owner')
    for (;;) {
      try {
        fs.mkdirSync(this.mutexDir)
        fs.writeFileSync(owner, `${process.pid} ${this.host}`)
        break
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
        this.breakStaleMutex(owner)
        if (Date.now() > deadline)
          throw new Error(`bench-lock: mutex ${this.mutexDir} held for 60s`)
        Bun.sleepSync(15 + Math.random() * 20)
      }
    }
    try {
      return fn()
    } finally {
      fs.rmSync(this.mutexDir, { recursive: true, force: true })
    }
  }

  private breakStaleMutex(owner: string) {
    let stat: fs.Stats
    try {
      stat = fs.statSync(this.mutexDir)
    } catch {
      return
    }
    let dead = false
    try {
      const [pid, host] = fs.readFileSync(owner, 'utf8').split(' ')
      dead = host === this.host && !this.isAlive(Number(pid))
    } catch {
      // Owner file not written yet; rely on age.
    }
    if (dead || Date.now() - stat.mtimeMs > MUTEX_STALE_MS) {
      fs.rmSync(this.mutexDir, { recursive: true, force: true })
      this.event(`broke stale mutex (${dead ? 'owner dead' : 'too old'})`)
    }
  }

  private readDir(dir: string): EntryState[] {
    const out: EntryState[] = []
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.endsWith('.json')) continue
      const file = path.join(dir, name)
      try {
        const entry = JSON.parse(fs.readFileSync(file, 'utf8')) as Entry
        out.push({ ...entry, heartbeatMs: fs.statSync(file).mtimeMs, file })
      } catch {
        // Half-written or just removed; the next poll sees it properly.
      }
    }
    return out
  }

  private readLegacy(): EntryState[] {
    if (!this.legacyDir) return []
    const out: EntryState[] = []
    for (const [name, kind] of [
      ['BENCH_RUNNING', 'bench'],
      ['TESTS_RUNNING', 'tests'],
    ] as const) {
      const file = path.join(this.legacyDir, name)
      try {
        const text = fs.readFileSync(file, 'utf8').trim()
        const [pid, startedAt, ...cmd] = text.split(' ')
        out.push({
          id: `legacy-${name}`,
          kind,
          pid: Number(pid),
          host: 'withlock.sh',
          startedAt: startedAt ?? '',
          command: cmd.join(' '),
          cwd: this.legacyDir,
          legacy: true,
          heartbeatMs: fs.statSync(file).mtimeMs,
          file,
        })
      } catch {
        // No legacy lock of this kind.
      }
    }
    return out
  }

  /**
   * Reads holders and waiters, deleting stale ones. Call inside `withMutex`
   * when the result decides an acquire; outside it for display only
   * (`prune: false`).
   */
  snapshot(prune = true): Snapshot & { pruned: string[] } {
    const check = {
      now: Date.now(),
      host: this.host,
      isAlive: this.isAlive,
      startMs: this.startMs,
    }
    const pruned: string[] = []
    const keep = (list: EntryState[]) =>
      list.filter((e) => {
        const reason = staleReason(e, check)
        if (!reason) return true
        if (prune) {
          fs.rmSync(e.file, { force: true })
          const msg = `removed stale ${e.kind} entry ${e.id} (${e.command}): ${reason}`
          pruned.push(msg)
          this.event(msg)
        }
        return !prune
      })
    return {
      holders: [...this.readLegacy(), ...keep(this.readDir(this.holdersDir))],
      queue: keep(this.readDir(this.queueDir)),
      pruned,
    }
  }

  queueFile(entry: Entry) {
    // Sortable by enqueue time, then id.
    return path.join(
      this.queueDir,
      `${Date.now().toString().padStart(15, '0')}-${entry.id}.json`,
    )
  }

  holderFile(entry: Entry) {
    return path.join(this.holdersDir, `${entry.id}.json`)
  }

  enqueue(entry: Entry) {
    const file = this.queueFile(entry)
    this.withMutex(() => fs.writeFileSync(file, JSON.stringify(entry, null, 2)))
    return file
  }

  /** One acquire attempt. On success moves the entry from the queue to the holders. */
  tryAcquire(entry: Entry, queueFile: string) {
    return this.withMutex(() => {
      const snap = this.snapshot(true)
      if (!fs.existsSync(queueFile)) {
        // Another process judged this waiter stale (laptop sleep); re-queue.
        fs.writeFileSync(queueFile, JSON.stringify(entry, null, 2))
        snap.queue = this.snapshot(false).queue
      }
      const verdict = canAcquire(entry, snap)
      if (verdict.ok) {
        fs.writeFileSync(this.holderFile(entry), JSON.stringify(entry, null, 2))
        fs.rmSync(queueFile, { force: true })
        this.event(`acquired ${entry.kind} ${entry.id}: ${entry.command}`)
      }
      return { ...verdict, snapshot: snap }
    })
  }

  /** Rewrites the holder file, e.g. after the command started and `childPid` is known. */
  updateHolder(entry: Entry) {
    this.withMutex(() =>
      fs.writeFileSync(this.holderFile(entry), JSON.stringify(entry, null, 2)),
    )
  }

  release(entry: Entry) {
    fs.rmSync(this.holderFile(entry), { force: true })
    this.event(`released ${entry.kind} ${entry.id}`)
  }

  leaveQueue(queueFile: string) {
    fs.rmSync(queueFile, { force: true })
  }

  /**
   * Heartbeat for a holder. Returns false if another process removed the
   * holder file (it judged the lock stale); the file is written again so the
   * lock stays held, and the caller records a warning.
   */
  heartbeatHolder(entry: Entry) {
    const file = this.holderFile(entry)
    if (fs.existsSync(file)) {
      this.touch(file)
      return true
    }
    this.withMutex(() => fs.writeFileSync(file, JSON.stringify(entry, null, 2)))
    this.event(
      `holder file for ${entry.id} was removed while held; wrote it again`,
    )
    return false
  }

  touch(file: string) {
    const now = new Date()
    try {
      fs.utimesSync(file, now, now)
    } catch {
      // Removed by a stale sweep; the acquire loop writes queue files again.
    }
  }
}
