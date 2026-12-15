// Usage: tsx scripts/store-report.ts <rounds dir> [base] [targets,comma]
// Markdown report of rounds output (<scenario>_<version>_r<N>.json), base
// against each target, in the `base → target (±%)` cell format of
// `bench.ts report`. Defaults: base 9.3.0, targets
// 9.3.0-tuned,use-store,use-store-sync.
//
// Headline metric: CPU-profile JS+GC time (computeProfiledJs in
// runBenchmarks.ts) per dispatch, both counted over the same profile window.
// CDP script time misses work in promise continuations, which is where
// react-redux renders in the async chat drivers. Total JS+GC over the window
// is reported next to it: arms complete different numbers of dispatches in a
// fixed window, and per-dispatch numbers credit the arm that completes more.
// `Blocked` is left out: store updates are transitions that render outside
// the `store.update` call, so it measures where work runs, not how much (see
// the README's `Blocked` section).
//
// Rounds are paired by round number; a scenario missing a round in either arm
// is an error, not silently dropped.
import fs from 'fs'
import path from 'path'

const [dir, base = '9.3.0', targetsArg = '9.3.0-tuned,use-store,use-store-sync'] =
  process.argv.slice(2)
if (!dir) {
  console.error('Usage: tsx scripts/store-report.ts <rounds dir> [base] [targets,comma]')
  process.exit(1)
}
const targets = targetsArg.split(',')

// Which comparison a scenario's ratio is evidence for. See FAIRNESS.md.
const GROUPS: Record<string, string> = {
  'rtkq-separate-queries': 'not comparable',
  'one-component-many-slices': 'not comparable',
  'many-components-many-slices': 'fan-out',
  'many-components-many-slices-bugged': 'fan-out',
  'multi-selector-component': 'fan-out',
  'realistic-slice-count': 'fan-out',
  'selective-update': 'fan-out',
  'tree-view': 'fan-out',
  'rapid-dispatch': 'fan-out',
}
const groupOf = (s: string) => GROUPS[s] ?? 'same work'

type Run = {
  cdp: { scriptDuration: number; taskDuration: number }
  dispatch: { count: number }
  profiledJs?: number
}

// scenario -> version -> round -> run
const runs = new Map<string, Map<string, Map<number, Run>>>()
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const m = f.match(/^(.*)_(.*)_r(\d+)\.json$/)
  if (!m) continue
  const [, scenario, version, round] = m
  if (version !== base && !targets.includes(version)) continue
  if (!runs.has(scenario)) runs.set(scenario, new Map())
  const byVersion = runs.get(scenario)!
  if (!byVersion.has(version)) byVersion.set(version, new Map())
  byVersion.get(version)!.set(Number(round), JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')))
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
const geomean = (xs: number[]) => Math.exp(avg(xs.map(Math.log)))
const sig = (x: number) =>
  x === 0 ? '0' : Math.abs(x) >= 100 ? String(Math.round(x)) : x.toPrecision(3)
const pct = (a: number, b: number) => {
  const d = ((b - a) / a) * 100
  return `${d >= 0 ? '+' : ''}${d.toFixed(1)}%`
}
const cell = (a: number, b: number) => `${sig(a)} → ${sig(b)} (${pct(a, b)})`

const jsPerDispatch = (r: Run) => r.profiledJs! / r.dispatch.count
const scenarios = [...runs.keys()].sort(
  (a, b) => groupOf(a).localeCompare(groupOf(b)) || a.localeCompare(b),
)

function pairedRounds(scenario: string, target: string): [Run, Run][] {
  const a = runs.get(scenario)?.get(base)
  const b = runs.get(scenario)?.get(target)
  if (!a || !b) return []
  const ra = [...a.keys()].sort((x, y) => x - y)
  const rb = [...b.keys()].sort((x, y) => x - y)
  if (ra.join() !== rb.join())
    throw new Error(`${scenario}: rounds ${ra} for ${base} but ${rb} for ${target}`)
  for (const r of ra)
    if (a.get(r)!.profiledJs === undefined || b.get(r)!.profiledJs === undefined)
      throw new Error(`${scenario} r${r}: missing profiledJs`)
  return ra.map((r) => [a.get(r)!, b.get(r)!])
}

for (const target of targets) {
  console.log(`\n### \`${target}\` vs \`${base}\`\n`)
  console.log(
    '| Scenario | Group | JS+GC (ms/dispatch) | JS+GC total (ms) | Task (ms/dispatch) | Dispatches | JS+GC/dispatch per round (target / base) |',
  )
  console.log('| --- | --- | --- | --- | --- | --- | --- |')
  const perGroup = new Map<string, number[]>()
  const all: { ratio: number; totalRatio: number; maxRound: number; group: string }[] = []
  let rounds = 0
  for (const scenario of scenarios) {
    const pairs = pairedRounds(scenario, target)
    if (!pairs.length) continue
    rounds = Math.max(rounds, pairs.length)
    const A = pairs.map(([a]) => a)
    const B = pairs.map(([, b]) => b)
    const ja = avg(A.map(jsPerDispatch))
    const jb = avg(B.map(jsPerDispatch))
    const ta = avg(A.map((r) => r.profiledJs!))
    const tb = avg(B.map((r) => r.profiledJs!))
    const perRound = pairs.map(([a, b]) => jsPerDispatch(b) / jsPerDispatch(a))
    const group = groupOf(scenario)
    all.push({ ratio: jb / ja, totalRatio: tb / ta, maxRound: Math.max(...perRound), group })
    perGroup.set(group, [...(perGroup.get(group) ?? []), jb / ja])
    console.log(
      `| ${scenario} | ${group} | ${cell(ja, jb)} | ${cell(ta, tb)} | ${cell(
        avg(A.map((r) => r.cdp.taskDuration / r.dispatch.count)),
        avg(B.map((r) => r.cdp.taskDuration / r.dispatch.count)),
      )} | ${Math.round(avg(A.map((r) => r.dispatch.count)))} → ${Math.round(
        avg(B.map((r) => r.dispatch.count)),
      )} | ${perRound.map((x) => `${sig(x)}×`).join(', ')} |`,
    )
  }
  if (!all.length) continue
  const comparable = all.filter((x) => x.group !== 'not comparable')
  const lower = all.filter((x) => x.maxRound < 1).length
  console.log('')
  console.log(
    `_${all.length} scenarios, ${rounds} rounds, version order rotated per round. ` +
      `JS+GC per dispatch, \`${target}\` / \`${base}\`: geometric mean ${sig(geomean(comparable.map((x) => x.ratio)))}× ` +
      `excluding "not comparable" (${sig(geomean(all.map((x) => x.ratio)))}× with it), ` +
      `median ${sig(median(comparable.map((x) => x.ratio)))}×; ` +
      `total JS+GC geometric mean ${sig(geomean(comparable.map((x) => x.totalRatio)))}×. ` +
      [...perGroup].map(([g, xs]) => `${g}: ${sig(geomean(xs))}× (${xs.length})`).join('; ') +
      `. Lower in every round in ${lower}/${all.length}._`,
  )
}
