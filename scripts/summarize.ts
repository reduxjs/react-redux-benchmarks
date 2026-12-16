// Usage: bun scripts/summarize.ts <dir> [version...]
// Groups <scenario>_<version>_r<N>.json by scenario and version and averages
// metrics over rounds. The first version listed is the baseline for ratios.
// Default versions: every version found, sorted.
//
// "cycle ms" is the measured interaction time per switch: the sum of
// mean * count over every interaction series except `seq:total:*`, divided
// by the number of `switch:` and `seq:switch:` samples. "script ms/switch" divides CDP script time by switches, so it
// includes setup and idle-time work.
import fs from 'fs'
import path from 'path'

const [dir, ...requested] = process.argv.slice(2)
type Series = { count: number; mean: number; p50: number; p95: number }
type Run = {
  cdp: { scriptDuration: number; taskDuration: number }
  dispatch: { count: number }
  profiledJs?: number
  wallTime: number
  interactions?: Record<string, Series>
}
const groups = new Map<string, Run[]>()
const found = new Set<string>()
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const m = f.match(/^(.*)_(.*)_r(\d+)\.json$/)
  if (!m) continue
  found.add(m[2])
  const key = `${m[1]}|${m[2]}`
  const runs = groups.get(key) ?? []
  runs.push(JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
  groups.set(key, runs)
}
const versions = requested.length ? requested : [...found].sort()
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const range = (xs: number[]) =>
  xs.length > 1 ? `${Math.min(...xs).toFixed(1)}–${Math.max(...xs).toFixed(1)}` : ''

const isSwitch = (n: string) => n.startsWith('switch:') || n.startsWith('seq:switch:')
const switches = (r: Run) =>
  Object.entries(r.interactions ?? {})
    .filter(([n]) => isSwitch(n))
    .reduce((t, [, s]) => t + s.count, 0)
// `seq:total:*` is the sum of the sequence step series, so it is left out to
// count each switch cycle once.
const cycleMs = (r: Run) =>
  Object.entries(r.interactions ?? {})
    .filter(([n]) => !n.startsWith('seq:total:'))
    .reduce((t, [, s]) => t + s.mean * s.count, 0) / switches(r)

const scenarios = [...new Set([...groups.keys()].map((k) => k.split('|')[0]))].sort()
for (const scenario of scenarios) {
  const runs = versions.map((v) => groups.get(`${scenario}|${v}`) ?? [])
  console.log(
    `\n## ${scenario}  (rounds: ${versions.map((v, i) => `${v}=${runs[i].length}`).join(', ')})`,
  )
  const header = ['metric', ...versions, ...versions.slice(1).map((_, i) => `v${i + 1}/v0`), 'ranges']
  const rows: string[][] = [header]
  const push = (name: string, pick: (r: Run) => number | undefined) => {
    const values = runs.map((rs) =>
      rs.map(pick).filter((x): x is number => x !== undefined && Number.isFinite(x)),
    )
    if (values.some((xs) => !xs.length)) return
    const means = values.map(avg)
    rows.push([
      name,
      ...means.map((x) => x.toFixed(2)),
      ...means.slice(1).map((x) => (x / means[0]).toFixed(2)),
      values.map(range).join(' / '),
    ])
  }
  const perSec = (r: Run, v: number) => (v / r.wallTime) * 1000
  push('script ms/s', (r) => perSec(r, r.cdp.scriptDuration))
  push('task ms/s', (r) => perSec(r, r.cdp.taskDuration))
  // Per dispatch, so arms that complete different numbers of dispatches in
  // the window compare fairly. `JS+GC` is CPU-profile JS+GC time (see
  // computeProfiledJs in runBenchmarks.ts), which counts work in promise
  // continuations that CDP script time misses.
  push('JS+GC ms/dispatch', (r) =>
    r.profiledJs === undefined ? undefined : r.profiledJs / r.dispatch.count,
  )
  push('script ms/dispatch', (r) => r.cdp.scriptDuration / r.dispatch.count)
  push('task ms/dispatch', (r) => r.cdp.taskDuration / r.dispatch.count)
  push('dispatches', (r) => r.dispatch.count)
  push('switches', (r) => switches(r))
  push('cycle ms', cycleMs)
  push('script ms/switch', (r) => r.cdp.scriptDuration / switches(r))
  const names = new Set<string>()
  for (const rs of runs) for (const r of rs) for (const n of Object.keys(r.interactions ?? {})) names.add(n)
  for (const n of [...names].sort()) {
    push(`${n} mean`, (r) => r.interactions?.[n]?.mean)
    push(`${n} p50`, (r) => r.interactions?.[n]?.p50)
    push(`${n} p95`, (r) => r.interactions?.[n]?.p95)
    push(`${n} count`, (r) => r.interactions?.[n]?.count)
  }
  const widths = header.map((_, i) => Math.max(...rows.map((r) => r[i].length)))
  for (const r of rows) console.log('| ' + r.map((c, i) => c.padEnd(widths[i])).join(' | ') + ' |')
}
