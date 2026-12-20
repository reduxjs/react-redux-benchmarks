// Runs cost-model pages in headless Chromium and appends one JSON line per page.
//   tsx costmodel/scripts/run.ts --plan <plan name or file> --out <run name or dir> --dist <bundle dir> --mode count|time [--rounds R] [--only cfg1,cfg2] [--trace]
// --trace (time mode) records a Chromium trace per page and stores, per timed dispatch,
// the GC time V8 reports inside that dispatch (see gcInDispatches).
// --cpuprofile (time mode) records a V8 sampling CPU profile of each page (mount, warmup
// and timed dispatches) to <out>/profiles/<config>~<label>~r<round>.cpuprofile.
// Count pages run each (config, arm) once, plus a mutant page per arm for the
// configs listed in plan.mutants. Time pages run R rounds; each round visits
// every config with the arms in forward order on even rounds and reverse order
// on odd rounds (ABBA), and includes an A/A copy of plan.aa.
import { chromium, type Browser } from 'playwright'
import express from 'express'
import path from 'path'
import fs from 'fs-extra'
import { distDirFor, resolvePlan, resolveRunDir } from './paths'

interface Config {
  name: string
  [key: string]: string | number
}
interface Plan {
  arms: string[]
  aa: string
  base: Record<string, number>
  configs: Config[]
  mutants: string[]
  timing: Record<string, number>
  count: Record<string, number>
}

const arg = (name: string, fallback?: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}

const planRef = resolvePlan(arg('plan')!)
const plan: Plan = fs.readJsonSync(planRef.file)
const outDir = resolveRunDir(arg('out') ?? planRef.name)
const mode = arg('mode', 'count')!
const rounds = Number(arg('rounds', '4'))
const only = arg('only')?.split(',')
const port = Number(arg('port', '9471'))
const trace = process.argv.includes('--trace')
const cpuProfile = process.argv.includes('--cpuprofile')
const dist = path.resolve(arg('dist') ?? distDirFor(planRef.name))

function startServer() {
  const app = express()
  app.use((_req, res, next) => {
    // Cross-origin isolation gives performance.now() 5 µs resolution instead of 100 µs.
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
    next()
  })
  app.use(express.static(dist))
  return new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const server = app.listen(port, () => resolve(server))
  })
}

interface TraceEvent {
  name: string
  cat: string
  ph: string
  ts: number
  dur?: number
  id?: string
  id2?: { local?: string }
  tid: number
  pid: number
}

const GC_CATEGORIES = [
  'devtools.timeline',
  'v8',
  'disabled-by-default-v8.gc',
  'blink.user_timing',
]

/**
 * Sums GC event time that falls inside each cm-dispatch measure. Returns per-name totals
 * over all dispatches (ms) plus per-dispatch MinorGC/MajorGC time, because the V8.GC_*
 * events nest inside the MinorGC/MajorGC ones and must not be added together.
 */
function gcInDispatches(events: TraceEvent[]) {
  const begins = new Map<string, number>()
  const windows: [number, number][] = []
  for (const e of events) {
    if (e.name !== 'cm-dispatch' || !e.cat.includes('blink.user_timing'))
      continue
    const key = e.id ?? e.id2?.local ?? ''
    if (e.ph === 'b') begins.set(key, e.ts)
    else if (e.ph === 'e' && begins.has(key)) {
      windows.push([begins.get(key)!, e.ts])
      begins.delete(key)
    }
  }
  windows.sort((a, b) => a[0] - b[0])
  const gcEvents = events.filter(
    (e) =>
      e.ph === 'X' &&
      e.dur !== undefined &&
      (e.name === 'MinorGC' ||
        e.name === 'MajorGC' ||
        e.name.startsWith('V8.GC')),
  )
  const byName: Record<string, number> = {}
  const perDispatch = windows.map(() => ({ minor: 0, major: 0 }))
  for (const e of gcEvents) {
    const s = e.ts
    const f = e.ts + e.dur!
    for (let i = 0; i < windows.length; i++) {
      const [a, b] = windows[i]
      if (b <= s) continue
      if (a >= f) break
      const overlap = (Math.min(b, f) - Math.max(a, s)) / 1000
      byName[e.name] = (byName[e.name] ?? 0) + overlap
      if (e.name === 'MinorGC') perDispatch[i].minor += overlap
      if (e.name === 'MajorGC') perDispatch[i].major += overlap
    }
  }
  return { windows: windows.length, byName, perDispatch }
}

async function runPage(
  browser: Browser,
  query: Record<string, string | number>,
  profilePath?: string,
) {
  const context = await browser.newContext()
  const page = await context.newPage()
  if (trace) await browser.startTracing(page, { categories: GC_CATEGORIES })
  const cdp = profilePath ? await context.newCDPSession(page) : undefined
  if (cdp) {
    await cdp.send('Profiler.enable')
    await cdp.send('Profiler.setSamplingInterval', { interval: 50 })
    await cdp.send('Profiler.start')
  }
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  const qs = new URLSearchParams(
    Object.entries(query).map(([k, v]) => [k, String(v)]),
  )
  try {
    await page.goto(`http://localhost:${port}/index.html?${qs}`)
    await page.waitForFunction(
      () => (window as { __result?: unknown }).__result !== undefined,
      null,
      {
        timeout: 600_000,
        polling: 200,
      },
    )
    const result = (await page.evaluate(
      () => (window as { __result?: unknown }).__result,
    )) as Record<string, unknown>
    if (cdp && profilePath) {
      const { profile } = await cdp.send('Profiler.stop')
      fs.outputJsonSync(profilePath, profile)
    }
    if (trace) {
      const buf = await browser.stopTracing()
      const parsed = JSON.parse(buf.toString()) as
        | { traceEvents: TraceEvent[] }
        | TraceEvent[]
      const events = Array.isArray(parsed) ? parsed : parsed.traceEvents
      return { ...result, gc: gcInDispatches(events), pageErrors: errors }
    }
    return { ...result, pageErrors: errors }
  } finally {
    await context.close()
  }
}

async function main() {
  fs.ensureDirSync(outDir)
  const server = await startServer()
  const browser = await chromium.launch({
    headless: true,
    args: ['--js-flags=--expose-gc', '--disable-renderer-backgrounding'],
  })
  const configs = plan.configs.filter((c) => !only || only.includes(c.name))
  const file = path.join(
    outDir,
    mode === 'count' ? 'counts.jsonl' : 'time.jsonl',
  )
  const write = (rec: unknown) =>
    fs.appendFileSync(file, JSON.stringify(rec) + '\n')
  const t0 = Date.now()
  try {
    if (mode === 'count') {
      for (const cfg of configs) {
        const jobs: { arm: string; mutant: boolean }[] = plan.arms.map(
          (arm) => ({ arm, mutant: false }),
        )
        if (plan.mutants.includes(cfg.name))
          jobs.push(...plan.arms.map((arm) => ({ arm, mutant: true })))
        for (const job of jobs) {
          const { name, ...knobs } = cfg
          const res = await runPage(browser, {
            ...plan.base,
            ...knobs,
            ...plan.count,
            arm: job.arm,
            count: 1,
            ...(job.mutant ? { mutant: 1 } : {}),
          })
          write({ config: name, arm: job.arm, mutant: job.mutant, ...res })
          console.log(
            `count ${name} ${job.arm}${job.mutant ? ' mutant' : ''} ${(Date.now() - t0) / 1000}s`,
          )
        }
      }
    } else {
      const labels = [...plan.arms, `${plan.aa}~aa`]
      for (let r = 0; r < rounds; r++) {
        for (const cfg of configs) {
          const order = r % 2 === 0 ? labels : [...labels].reverse()
          for (const label of order) {
            const arm = label.replace(/~aa$/, '')
            const { name, ...knobs } = cfg
            const res = await runPage(
              browser,
              {
                ...plan.base,
                ...knobs,
                ...plan.timing,
                arm,
                seed: 1 + r,
                ...(trace ? { trace: 1 } : {}),
              },
              cpuProfile
                ? path.join(
                    outDir,
                    'profiles',
                    `${name}~${label}~r${r}.cpuprofile`,
                  )
                : undefined,
            )
            const { times, ...rest } = res as { times?: number[] }
            write({ config: name, label, arm, round: r, times, ...rest })
            const meanMs = (res as { meanMs?: number }).meanMs
            console.log(
              `time r${r} ${name} ${label} ${meanMs?.toFixed(3)} ms ${(Date.now() - t0) / 1000}s`,
            )
          }
        }
      }
    }
  } finally {
    await browser.close()
    server.close()
  }
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
