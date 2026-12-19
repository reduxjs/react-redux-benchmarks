import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  ALIVE_STALE_MS,
  type Entry,
  type EntryState,
  FOREIGN_STALE_MS,
  LockStore,
  canAcquire,
  pidAlive,
  staleReason,
} from './lock.ts'
import { parseCpuList } from './index.ts'

const CLI = path.join(import.meta.dir, 'index.ts')
const HOST = 'test-host/test'
const T0 = Date.parse('2026-12-18T12:00:00Z')

function state(over: Partial<EntryState> = {}): EntryState {
  return {
    id: over.id ?? 'e1',
    kind: 'bench',
    pid: 100,
    host: HOST,
    startedAt: new Date(T0).toISOString(),
    command: 'cmd',
    cwd: '/x',
    heartbeatMs: T0,
    file: '/x/e1.json',
    ...over,
  }
}

const alive =
  (...pids: number[]) =>
  (pid: number) =>
    pids.includes(pid)

describe('staleReason', () => {
  test('live process with a fresh heartbeat is not stale', () => {
    const check = { now: T0 + 1000, host: HOST, isAlive: alive(100) }
    expect(staleReason(state(), check)).toBeUndefined()
  })

  test('dead process is stale', () => {
    const check = { now: T0 + 1000, host: HOST, isAlive: alive() }
    expect(staleReason(state(), check)).toContain('not running')
  })

  test('dead bench-lock process with a running command is not stale', () => {
    const check = { now: T0 + 1000, host: HOST, isAlive: alive(200) }
    expect(staleReason(state({ childPid: 200 }), check)).toBeUndefined()
    expect(
      staleReason(state({ childPid: 200 }), { ...check, isAlive: alive() }),
    ).toContain('pid 200')
  })

  test('quiet heartbeat alone does not break the lock (laptop sleep)', () => {
    const check = {
      now: T0 + ALIVE_STALE_MS * 3,
      host: HOST,
      isAlive: alive(100),
      startMs: () => T0 - 60_000,
    }
    expect(staleReason(state(), check)).toBeUndefined()
  })

  test('PID reused by a newer process is stale once the heartbeat stops', () => {
    const check = {
      now: T0 + ALIVE_STALE_MS * 3,
      host: HOST,
      isAlive: alive(100),
      startMs: () => T0 + ALIVE_STALE_MS,
    }
    expect(staleReason(state(), check)).toContain('now belongs to')
    // With a fresh heartbeat the start time is not even checked.
    expect(
      staleReason(state({ heartbeatMs: check.now }), check),
    ).toBeUndefined()
  })

  test('entries from another host go stale only by heartbeat', () => {
    const e = state({ host: 'other/linux' })
    const isAlive = alive()
    expect(
      staleReason(e, { now: T0 + 1000, host: HOST, isAlive }),
    ).toBeUndefined()
    expect(
      staleReason(e, {
        now: T0 + FOREIGN_STALE_MS + 1000,
        host: HOST,
        isAlive,
      }),
    ).toContain('no heartbeat')
  })

  test('old withlock.sh entries are never stale', () => {
    const check = { now: T0 + 1e9, host: HOST, isAlive: alive() }
    expect(staleReason(state({ legacy: true }), check)).toBeUndefined()
  })
})

describe('canAcquire', () => {
  const holder = (kind: Entry['kind'], id = `h-${kind}`) => state({ id, kind })

  test('bench excludes everything; count shares with count and tests', () => {
    const me = (kind: Entry['kind']) => state({ id: 'me', kind })
    const ok = (kind: Entry['kind'], held: Entry['kind']) =>
      canAcquire(me(kind), { holders: [holder(held)], queue: [me(kind)] }).ok
    expect(ok('bench', 'count')).toBe(false)
    expect(ok('bench', 'tests')).toBe(false)
    expect(ok('tests', 'bench')).toBe(false)
    expect(ok('tests', 'tests')).toBe(false)
    expect(ok('tests', 'count')).toBe(true)
    expect(ok('count', 'count')).toBe(true)
    expect(ok('count', 'tests')).toBe(true)
    expect(ok('count', 'bench')).toBe(false)
  })

  test('a waiting bench run blocks later count runs', () => {
    const bench = state({ id: 'b', kind: 'bench' })
    const count = state({ id: 'c', kind: 'count' })
    const snap = {
      holders: [holder('count', 'running')],
      queue: [bench, count],
    }
    expect(canAcquire(count, snap).ok).toBe(false)
    expect(canAcquire(count, snap).blockingWaiters.map((w) => w.id)).toEqual([
      'b',
    ])
    expect(canAcquire(bench, snap).ok).toBe(false)
  })
})

test('parseCpuList', () => {
  expect(parseCpuList('0-3,8,10-11')).toEqual([0, 1, 2, 3, 8, 10, 11])
  expect(() => parseCpuList('3-1')).toThrow()
  expect(() => parseCpuList('a')).toThrow()
})

let dir: string
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bench-lock-test-'))
})
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

function entry(id: string, kind: Entry['kind'], pid = process.pid): Entry {
  return {
    id,
    kind,
    pid,
    host: HOST,
    startedAt: new Date().toISOString(),
    command: id,
    cwd: dir,
  }
}

describe('LockStore', () => {
  test('a stale holder is removed on the next acquire attempt', () => {
    const store = new LockStore(dir, undefined, alive(process.pid), HOST)
    const dead = entry('dead', 'bench', 999_999)
    fs.writeFileSync(store.holderFile(dead), JSON.stringify(dead))
    const me = entry('me', 'bench')
    const result = store.tryAcquire(me, store.enqueue(me))
    expect(result.ok).toBe(true)
    expect(result.snapshot.pruned[0]).toContain(
      'removed stale bench entry dead',
    )
    expect(fs.existsSync(store.holderFile(dead))).toBe(false)
    expect(fs.readdirSync(store.queueDir)).toEqual([])
  })

  test('old withlock.sh files count as holders and are left alone', () => {
    const legacy = path.join(dir, 'legacy')
    fs.mkdirSync(legacy)
    fs.writeFileSync(
      path.join(legacy, 'TESTS_RUNNING'),
      '12345 2026-12-18T15:20:17-05:00 pnpm exec vitest --run',
    )
    const store = new LockStore(path.join(dir, 'lock'), legacy, alive(), HOST)
    const tests = entry('t', 'tests')
    const blocked = store.tryAcquire(tests, store.enqueue(tests))
    expect(blocked.ok).toBe(false)
    expect(blocked.blockingHolders[0].command).toBe('pnpm exec vitest --run')
    const count = entry('c', 'count')
    expect(store.tryAcquire(count, store.enqueue(count)).ok).toBe(true)
    expect(fs.existsSync(path.join(legacy, 'TESTS_RUNNING'))).toBe(true)
  })

  test('a waiter whose queue file was removed keeps its place by writing it again', () => {
    const store = new LockStore(dir, undefined, alive(process.pid), HOST)
    const me = entry('me', 'tests')
    const file = store.enqueue(me)
    fs.rmSync(file)
    expect(store.tryAcquire(me, file).ok).toBe(true)
  })
})

// End-to-end tests run the CLI as separate processes.
const env = () => ({
  ...process.env,
  BENCH_LOCK_DIR: dir,
  BENCH_LOCK_LEGACY_DIR: '',
})

function holders() {
  const d = path.join(dir, 'holders')
  return fs.existsSync(d) ? fs.readdirSync(d) : []
}

async function waitFor(cond: () => boolean, ms = 15_000) {
  const end = Date.now() + ms
  while (!cond()) {
    if (Date.now() > end) throw new Error('timed out')
    await Bun.sleep(50)
  }
}

describe('CLI', () => {
  test('power --json reports whether timed runs would be refused', () => {
    const run = (scheme: string) =>
      Bun.spawnSync(['bun', CLI, 'power', '--json'], {
        env: { ...env(), BENCH_LOCK_PERF_SCHEME: scheme },
      })
    const refused = run('^no scheme has this name$')
    expect(refused.exitCode).toBe(75)
    const body = JSON.parse(refused.stdout.toString())
    expect(body.okForTimedRuns).toBe(false)
    expect(body.problems.join(' ')).toContain('power scheme')
    const any = run('.')
    const anyBody = JSON.parse(any.stdout.toString())
    expect(any.exitCode).toBe(anyBody.okForTimedRuns ? 0 : 75)
  })

  test('concurrent tests runs never overlap', async () => {
    const worker = path.join(dir, 'worker.ts')
    const log = path.join(dir, 'intervals.log')
    fs.writeFileSync(
      worker,
      `import fs from 'node:fs'
const start = Date.now()
await Bun.sleep(300)
fs.appendFileSync(${JSON.stringify(log)}, start + ' ' + Date.now() + '\\n')
`,
    )
    const procs = Array.from({ length: 4 }, () =>
      Bun.spawn(['bun', CLI, 'tests', '--', 'bun', worker], {
        env: env(),
        stdio: ['ignore', 'ignore', 'ignore'],
      }),
    )
    expect(await Promise.all(procs.map((p) => p.exited))).toEqual([0, 0, 0, 0])
    const spans = fs
      .readFileSync(log, 'utf8')
      .trim()
      .split('\n')
      .map((l) => l.split(' ').map(Number))
      .sort((a, b) => a[0] - b[0])
    expect(spans.length).toBe(4)
    for (let i = 1; i < spans.length; i++)
      expect(spans[i][0]).toBeGreaterThanOrEqual(spans[i - 1][1])
    expect(holders()).toEqual([])
  }, 60_000)

  test('a waiter prints the waiting report again only when the blockers change', async () => {
    const legacy = path.join(dir, 'legacy')
    fs.mkdirSync(legacy)
    fs.writeFileSync(
      path.join(legacy, 'TESTS_RUNNING'),
      '12345 2026-12-18T15:20:17-05:00 some old test run',
    )
    const p = Bun.spawn(['bun', CLI, 'tests', '--timeout', '0.1', 'exit 0'], {
      env: { ...env(), BENCH_LOCK_LEGACY_DIR: legacy },
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    const stderr = await new Response(p.stderr).text()
    expect(await p.exited).toBe(76)
    expect(stderr.match(/bench-lock: waiting /g)?.length).toBe(1)
  }, 30_000)

  test('a failing command releases the lock and passes its exit code through', async () => {
    const p = Bun.spawn(['bun', CLI, 'count', 'exit 3'], {
      env: env(),
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    expect(await p.exited).toBe(3)
    expect(holders()).toEqual([])
    const runs = fs.readFileSync(path.join(dir, 'runs.jsonl'), 'utf8')
    expect(JSON.parse(runs.trim()).exitCode).toBe(3)
  }, 30_000)

  test('a killed holder frees the lock once its command is gone too', async () => {
    const marker = path.join(dir, 'child.pid')
    const worker = path.join(dir, 'sleeper.ts')
    fs.writeFileSync(
      worker,
      `import fs from 'node:fs'
fs.writeFileSync(${JSON.stringify(marker)}, String(process.pid))
await Bun.sleep(60_000)
`,
    )
    const holder = Bun.spawn(['bun', CLI, 'tests', '--', 'bun', worker], {
      env: env(),
      stdio: ['ignore', 'ignore', 'ignore'],
    })
    await waitFor(() => fs.existsSync(marker))
    const childPid = Number(fs.readFileSync(marker, 'utf8'))
    holder.kill('SIGINT')
    const code = await holder.exited

    if (process.platform === 'win32') {
      // A kill on Windows ends bench-lock without running its handlers, so
      // the holder file stays. Bun's job object usually ends the command
      // too; while the command still runs, the lock must stay held.
      expect(holders().length).toBe(1)
      if (pidAlive(childPid)) {
        const status = Bun.spawnSync(['bun', CLI, 'status'], { env: env() })
        expect(status.stdout.toString()).toContain('held:\n  tests')
        process.kill(childPid)
        await waitFor(() => !pidAlive(childPid))
      }
    } else {
      // On Linux the signal handler kills the command and releases the lock.
      expect(code).toBe(130)
      await waitFor(() => !pidAlive(childPid))
      expect(holders()).toEqual([])
    }

    const next = Bun.spawn(['bun', CLI, 'tests', 'exit 0'], {
      env: env(),
      stdio: ['ignore', 'ignore', 'pipe'],
    })
    expect(await next.exited).toBe(0)
    if (process.platform === 'win32')
      expect(await new Response(next.stderr).text()).toContain(
        'removed stale tests entry',
      )
    expect(holders()).toEqual([])
  }, 60_000)
})
