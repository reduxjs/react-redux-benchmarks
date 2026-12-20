// Fit React per-unit costs from counts-mode cost meter runs.
//
// Usage: pnpm exec tsx costmodel/instrument/fit.ts <costmeter-*.json>...
//
// Input: costmodel/meter/run.ts output from a COSTMODEL_INSTRUMENT=counts
// build, so every record has `cm` with phase times, exact React work
// counters (discarded render work included) and render passes. Records are
// grouped per scenario and update key; groups use mean counts and median
// times.
//
// Output (markdown on stdout):
// - React price list: non-negative least squares fits of render, commit and
//   passive time over React work counters, each with the spread of its
//   coefficients when one scenario at a time is left out. React's prices
//   are the library-independent part of the model.
// - App parameters: per scenario, the costs that belong to the app and not
//   to React: write (reducer) time, µs per subscriber check, and µs per
//   component body left after React's fixed render costs.
// - Render passes: restarted passes and discarded work per update.

import { readFileSync } from 'node:fs'

interface CmRecord {
  ms: Record<string, number>
  counts: Record<string, number>
  discarded: Record<string, number>
  passes?: { lane: string; outcome: string; ms: number; by: string | null }[]
}
interface MeterRecord {
  key: string
  types: string[]
  checks: number
  dispatches: number
  domMutations: number
  unmounted: number
  cm?: CmRecord
}
interface Result {
  scenario: string
  version: string
  records: MeterRecord[]
}
interface Row {
  scenario: string
  key: string
  n: number
  x: Record<string, number>
  y: Record<string, number>
}

const files = process.argv.slice(2)
if (!files.length) throw new Error('usage: fit.ts <costmeter-*.json>...')
const results: Result[] = []
for (const f of files) {
  results.push(...(JSON.parse(readFileSync(f, 'utf8')) as Result[]))
}

const Y_KEYS = ['write', 'notify', 'gap', 'render', 'commit', 'passive']
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}
const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length

// An update that stays busy (a transition, a suspended render) absorbs the
// dispatches that arrive before it settles, so its meter key names whichever
// action came first. Key such groups by the set of action types instead.
function updateKey(r: MeterRecord): string {
  const distinct = [...new Set(r.types)].sort()
  return distinct.length > 1 ? distinct.join(' & ') : r.key
}

const rows: Row[] = []
for (const res of results) {
  const groups = new Map<string, CmRecord[]>()
  const meterGroups = new Map<string, MeterRecord[]>()
  for (const r of res.records) {
    const cm = r.cm
    if (cm?.counts?.beginWork === undefined) continue
    const key = updateKey(r)
    groups.set(key, [...(groups.get(key) ?? []), cm])
    meterGroups.set(key, [...(meterGroups.get(key) ?? []), r])
  }
  for (const [key, g] of groups) {
    if (g.length < 3 || key === '(mount)') continue
    const m = meterGroups.get(key)!
    const x: Record<string, number> = {}
    for (const k of Object.keys(g[0].counts))
      x[k] = mean(g.map((c) => c.counts[k] ?? 0))
    x.passes = x.freshStacks
    x.slices = x.renders
    x.discardedBodies = mean(g.map((c) => c.discarded.renderWithHooks ?? 0))
    x.restarts = mean(
      g.map(
        (c) => (c.passes ?? []).filter((p) => p.outcome === 'restarted').length,
      ),
    )
    x.checks = mean(m.map((r) => r.checks))
    x.dispatches = mean(m.map((r) => r.dispatches))
    x.dom = mean(m.map((r) => r.domMutations))
    x.unmounted = mean(m.map((r) => r.unmounted))
    const y: Record<string, number> = {}
    for (const k of [...Y_KEYS, 'discarded'])
      y[k] = median(g.map((c) => c.ms[k] ?? 0)) * 1000
    rows.push({ scenario: res.scenario, key, n: g.length, x, y })
  }
}

// Non-negative least squares by projected coordinate descent on the
// weighted normal equations.
function nnls(A: number[][], b: number[], w: number[]): number[] {
  const p = A[0].length
  const G = Array.from({ length: p }, () => new Array<number>(p).fill(0))
  const h = new Array<number>(p).fill(0)
  A.forEach((row, i) => {
    for (let j = 0; j < p; j++) {
      h[j] += w[i] * row[j] * b[i]
      for (let k = 0; k < p; k++) G[j][k] += w[i] * row[j] * row[k]
    }
  })
  const c = new Array<number>(p).fill(0)
  for (let it = 0; it < 20000; it++) {
    let delta = 0
    for (let j = 0; j < p; j++) {
      if (G[j][j] === 0) continue
      let s = h[j]
      for (let k = 0; k < p; k++) if (k !== j) s -= G[j][k] * c[k]
      const nv = Math.max(0, s / G[j][j])
      delta = Math.max(delta, Math.abs(nv - c[j]))
      c[j] = nv
    }
    if (delta < 1e-12) break
  }
  return c
}

function solve(rs: Row[], yk: string, terms: string[]) {
  const A = rs.map((r) => terms.map((t) => r.x[t] ?? 0))
  const b = rs.map((r) => r.y[yk])
  // Relative weighting: each row's error counts relative to its size, with
  // a 20 µs floor so tiny updates do not dominate.
  const w = b.map((v) => 1 / Math.max(20, v) ** 2)
  const c = nnls(A, b, w)
  const pred = A.map((row) => row.reduce((s, v, j) => s + v * c[j], 0))
  return { c, b, pred }
}

const fmt = (v: number) =>
  v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)

// Per-scenario terms: `<term>@` becomes one column per scenario, so a cost
// that belongs to the app (what a component body does) gets its own price in
// each scenario while React's terms stay shared.
function expand(rs: Row[], terms: string[]) {
  const scenarios = [...new Set(rs.map((r) => r.scenario))]
  const out: string[] = []
  for (const t of terms)
    if (t.endsWith('@')) for (const s of scenarios) out.push(t + s)
    else out.push(t)
  for (const r of rs)
    for (const t of out) {
      const at = t.indexOf('@')
      if (at > 0)
        r.x[t] = t.slice(at + 1) === r.scenario ? (r.x[t.slice(0, at)] ?? 0) : 0
    }
  return out
}

function fit(name: string, yk: string, spec: string[], rs: Row[]) {
  const terms = expand(rs, spec)
  const { c, b, pred } = solve(rs, yk, terms)
  const logErr = b.map((v, i) =>
    Math.abs(Math.log(Math.max(1, pred[i]) / Math.max(1, v))),
  )
  const within2x = logErr.filter((e) => e < Math.log(2)).length
  const scenarios = [...new Set(rs.map((r) => r.scenario))]
  const loso = scenarios.map(
    (s) =>
      solve(
        rs.filter((r) => r.scenario !== s),
        yk,
        terms,
      ).c,
  )
  const shared = terms.map((t) => !t.includes('@'))
  console.log(`\n### ${name}\n`)
  console.log(
    `${rs.length} update kinds in ${scenarios.length} scenarios; prediction within 2× for ${within2x}; median error ${fmt((Math.exp(median(logErr)) - 1) * 100)}%\n`,
  )
  console.log('| term | µs per unit | leave-one-scenario-out range |')
  console.log('|---|---|---|')
  terms.forEach((t, j) => {
    if (!shared[j]) return
    const v = loso.map((l) => l[j])
    console.log(
      `| ${t} | ${fmt(c[j])} | ${fmt(Math.min(...v))} – ${fmt(Math.max(...v))} |`,
    )
  })
  const local = terms.filter((t, j) => !shared[j] && c[j] > 0)
  if (local.length)
    console.log(
      `\nPer-scenario terms: ${local.map((t) => `${t.split('@')[1]} ${fmt(c[terms.indexOf(t)])}`).join(', ')}`,
    )
  const worst = rs
    .map((r, i) => ({ r, meas: b[i], pred: pred[i], e: logErr[i] }))
    .sort((a, z) => z.e - a.e)
    .slice(0, 6)
  console.log('\nWorst predictions:\n')
  for (const o of worst)
    console.log(
      `- ${o.r.scenario} \`${o.r.key.slice(0, 40)}\`: measured ${fmt(o.meas)} µs, predicted ${fmt(o.pred)} µs`,
    )
  return Object.fromEntries(terms.map((t, j) => [t, c[j]]))
}

console.log(
  `# Cost model fit\n\n${rows.length} update kinds from ${files.join(', ')}`,
)

console.log('\n## React price list')
const reactRender = [
  'passes',
  'slices',
  'beginWork',
  'mounted',
  'hostCompleted',
]
fit(
  'Render, one body price for all apps',
  'render',
  [...reactRender, 'renderWithHooks'],
  rows,
)
const renderC = fit(
  'Render, body price per app',
  'render',
  [...reactRender, 'renderWithHooks@'],
  rows,
)
fit(
  'Commit (mutation + layout)',
  'commit',
  ['commits', 'mutationFibers', 'dom', 'mounted', 'unmounted'],
  rows,
)
fit(
  'Passive effects',
  'passive',
  ['commits', 'renderWithHooks', 'mounted', 'unmounted'],
  rows,
)
fit(
  'Passive effects, body price per app',
  'passive',
  ['commits', 'mounted', 'unmounted', 'renderWithHooks@'],
  rows,
)

console.log('\n## App parameters\n')
console.log(
  'Body µs is render time left after the shared React render costs from the per-app fit, divided by component bodies run. Reducer and check costs are measured, not fitted.\n',
)
console.log(
  '| scenario | update | n | write µs | checks | µs/check | bodies | body µs | React render µs |',
)
console.log('|---|---|---|---|---|---|---|---|---|')
for (const r of rows) {
  const react = reactRender.reduce((s, t) => s + renderC[t] * (r.x[t] ?? 0), 0)
  const bodies = r.x.renderWithHooks
  const body = bodies >= 5 ? fmt(Math.max(0, r.y.render - react) / bodies) : '–'
  const perCheck = r.x.checks >= 50 ? fmt(r.y.notify / r.x.checks) : '–'
  console.log(
    `| ${r.scenario} | ${r.key.slice(0, 36)} | ${r.n} | ${fmt(r.y.write)} | ${fmt(r.x.checks)} | ${perCheck} | ${fmt(bodies)} | ${body} | ${fmt(react)} |`,
  )
}

console.log('\n## Render passes\n')
console.log(
  '| scenario | update | passes | slices | restarted | discarded bodies | discarded µs | render µs |',
)
console.log('|---|---|---|---|---|---|---|---|')
for (const r of rows.filter(
  (q) => q.x.restarts > 0 || q.x.slices > q.x.passes + 0.5,
))
  console.log(
    `| ${r.scenario} | ${r.key.slice(0, 36)} | ${fmt(r.x.passes)} | ${fmt(r.x.slices)} | ${fmt(r.x.restarts)} | ${fmt(r.x.discardedBodies)} | ${fmt(r.y.discarded)} | ${fmt(r.y.render)} |`,
  )
