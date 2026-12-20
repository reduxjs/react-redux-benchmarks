/**
 * Fits per-dispatch unit costs from a cost-model ladder run.
 *
 * Usage: tsx costmodel/scripts/fit.ts <run name or dir> [--plan plan] [--stat mean|median] [--boot 1000]
 * The plan defaults to <runDir>/plan.json, which `pnpm costmodel run` writes.
 * The model is a sum of per-item costs, so the page mean (which includes GC pauses) is the default statistic.
 * Reads <runDir>/counts.jsonl (deterministic counts) and <runDir>/time.jsonl (timed pages).
 * --arms a,b fits only those arms. --check-arms a,b gives each listed arm its own per-check term
 * (default rr-scan). --json file writes the fitted terms for predict.ts.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { resolvePlan, resolveRunDir } from './paths'

type Summary = { mean: number; min: number; max: number }
type CountRecord = {
  config: string
  arm: string
  mutant?: boolean
  counts: Record<string, Summary>
}
type TimeRecord = {
  config: string
  label: string
  arm: string
  round: number
  times: number[]
}
type Plan = { configs: { name: string }[]; heldOut?: string[] }

const args = process.argv.slice(2)
const runDir = resolveRunDir(args[0])
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const stat = flag('stat', 'mean')
const bootIterations = Number(flag('boot', '1000'))
const planFlag = flag('plan', '')
const planPath = planFlag
  ? resolvePlan(planFlag).file
  : existsSync(path.join(runDir, 'plan.json'))
    ? path.join(runDir, 'plan.json')
    : ''
const armFilter = flag('arms', '').split(',').filter(Boolean)
const checkArms = flag('check-arms', 'rr-scan').split(',').filter(Boolean)
const jsonOut = flag('json', '')

const readJsonl = <T>(file: string): T[] =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T)

const counts = readJsonl<CountRecord>(path.join(runDir, 'counts.jsonl')).filter(
  (r) => !r.mutant && (!armFilter.length || armFilter.includes(r.arm)),
)
const timesAll = readJsonl<TimeRecord>(path.join(runDir, 'time.jsonl'))
const plan: Plan | null = planPath
  ? (JSON.parse(readFileSync(planPath, 'utf8')) as Plan)
  : null
const heldOut = new Set(
  plan?.heldOut ??
    [...new Set(timesAll.map((r) => r.config))].filter((c) =>
      c.startsWith('HO'),
    ),
)

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b)
const quantile = (xs: number[], q: number) => {
  const s = sorted(xs)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return s[lo] + (s[hi] - s[lo]) * (pos - lo)
}
const median = (xs: number[]) => quantile(xs, 0.5)
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const pageStat = (t: number[]) => (stat === 'mean' ? mean(t) : median(t))

/** Solves A x = b by Gaussian elimination with partial pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++)
      if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) throw new Error(`singular at column ${c}`)
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

/** Weighted least squares with columns scaled to unit RMS for conditioning. */
function wls(X: number[][], y: number[], w: number[]): number[] {
  const p = X[0].length
  const scale = Array.from(
    { length: p },
    (_, j) => Math.sqrt(mean(X.map((r) => r[j] * r[j]))) || 1,
  )
  const A = Array.from({ length: p }, () => new Array<number>(p).fill(0))
  const b = new Array<number>(p).fill(0)
  X.forEach((row, i) => {
    const r = row.map((v, j) => v / scale[j])
    for (let j = 0; j < p; j++) {
      b[j] += w[i] * r[j] * y[i]
      for (let k = 0; k < p; k++) A[j][k] += w[i] * r[j] * r[k]
    }
  })
  return solve(A, b).map((v, j) => v / scale[j])
}

const arms = [...new Set(counts.map((r) => r.arm))]
const countOf = (config: string, arm: string) =>
  counts.find((r) => r.config === config && r.arm === arm)
const c = (rec: CountRecord, k: string) => rec.counts[k]?.mean ?? 0

/**
 * Model terms. Shared unit costs apply to every arm; per-arm terms capture the
 * subscription mechanism. rr-signals checks equal rendered rows on every config,
 * so its per-check cost is folded into its per-render term. Host fibers and DOM
 * writes are separate terms: context-coarse re-diffs 6 host fibers per row with no
 * DOM change, while the other arms re-render only rows whose DOM does change.
 */
const terms: { name: string; value: (rec: CountRecord) => number }[] = [
  ...arms.map((a) => ({
    name: `c0[${a}]`,
    value: (r: CountRecord) => (r.arm === a ? 1 : 0),
  })),
  ...checkArms
    .filter((a) => arms.includes(a))
    .map((a) => ({
      name: `check[${a}]`,
      value: (r: CountRecord) => (r.arm === a ? c(r, 'checks') : 0),
    })),
  ...arms.map((a) => ({
    name: `render[${a}]`,
    value: (r: CountRecord) => (r.arm === a ? c(r, 'rendered') : 0),
  })),
  { name: 'unit (derive)', value: (r) => c(r, 'deriveUnits') },
  { name: 'copy (slot)', value: (r) => c(r, 'slotsCopied') },
  { name: 'bail (fiber)', value: (r) => c(r, 'bailed') },
  { name: 'host (fiber)', value: (r) => c(r, 'hostVisited') },
  { name: 'dom (mutation)', value: (r) => c(r, 'domMutations') },
]

/**
 * Optional terms for testing what the base model misses (`--extra mounted,heap`):
 * mounted[arm] is a per-mounted-row cost beyond the counted fiber walk (not for rr-scan,
 * where checks already equal N, or context-coarse, where every row renders), and heap is
 * a cost per live state cell, (N + U)·(W + 2), which stands in for GC marking and
 * cache misses that grow with heap size rather than with the work counted per dispatch.
 * mlog and mn test whether the cost of each changed row grows with the size of the
 * state and tree it sits in.
 */
const extra = new Set(flag('extra', '').split(',').filter(Boolean))
const param = (r: CountRecord, k: string) => Number(r.params[k] ?? 0)
if (extra.has('mounted'))
  for (const a of arms.filter((x) => x !== 'context-coarse' && x !== 'rr-scan'))
    terms.push({
      name: `mounted[${a}]`,
      value: (r) => (r.arm === a ? param(r, 'n') : 0),
    })
if (extra.has('mlog'))
  terms.push({
    name: 'changed row × log2 heap',
    value: (r) =>
      param(r, 'm') *
      Math.log2((param(r, 'n') + param(r, 'u')) * (param(r, 'w') + 2)),
  })
if (extra.has('mn'))
  terms.push({
    name: 'changed row × mounted row (per 1e6)',
    value: (r) => (param(r, 'm') * param(r, 'n')) / 1e6,
  })
if (extra.has('heap'))
  terms.push({
    name: 'heap (live cell)',
    value: (r) => (param(r, 'n') + param(r, 'u')) * (param(r, 'w') + 2),
  })

type Cell = { config: string; arm: string; rec: CountRecord; rounds: number[] }
const cells: Cell[] = []
for (const config of [...new Set(timesAll.map((r) => r.config))]) {
  for (const arm of arms) {
    const rec = countOf(config, arm)
    const rounds = timesAll
      .filter((r) => r.config === config && r.label === arm)
      .map((r) => pageStat(r.times))
    if (rec && rounds.length) cells.push({ config, arm, rec, rounds })
  }
}
const train = cells.filter((x) => !heldOut.has(x.config))
const test = cells.filter((x) => heldOut.has(x.config))
if (train.length < terms.length) {
  console.log(
    `Not enough timed cells to fit: ${train.length} training cells for ${terms.length} terms. ` +
      'Use a plan with more configs; the smoke plan only checks that the pipeline runs.',
  )
  process.exit(0)
}

const fitCells = (cs: Cell[], ys: number[]) =>
  wls(
    cs.map((x) => terms.map((t) => t.value(x.rec))),
    ys,
    ys.map((y) => 1 / (y * y)),
  )
const predict = (beta: number[], rec: CountRecord) =>
  terms.reduce((s, t, j) => s + beta[j] * t.value(rec), 0)

const beta = fitCells(
  train,
  train.map((x) => mean(x.rounds)),
)
const rand = mulberry32(20261216)
const resample = (xs: number[]) =>
  mean(xs.map(() => xs[Math.floor(rand() * xs.length)]))
const boots: number[][] = []
const bootErr: number[][] = []
for (let i = 0; i < bootIterations; i++) {
  const b = fitCells(
    train,
    train.map((x) => resample(x.rounds)),
  )
  boots.push(b)
  bootErr.push(test.map((x) => predict(b, x.rec) / resample(x.rounds) - 1))
}
const ci = (xs: number[]) => [quantile(xs, 0.025), quantile(xs, 0.975)]
const us = (v: number) => (v * 1000).toFixed(3)

const lines: string[] = []
lines.push(
  `# Fit: ${runDir} (page ${stat}, ${train.length} train cells, ${test.length} held-out cells, ${bootIterations} bootstrap)`,
)
lines.push('', '| term | µs | 95% CI |', '|---|---|---|')
terms.forEach((t, j) => {
  const [lo, hi] = ci(boots.map((b) => b[j]))
  lines.push(`| ${t.name} | ${us(beta[j])} | ${us(lo)} – ${us(hi)} |`)
})

const residualRows = (cs: Cell[]) =>
  cs.map((x) => ({ ...x, pred: predict(beta, x.rec), obs: mean(x.rounds) }))
const trainRes = residualRows(train).map((r) => r.pred / r.obs - 1)
lines.push(
  '',
  `Training residuals: median |err| ${(median(trainRes.map(Math.abs)) * 100).toFixed(1)}%, max |err| ${(Math.max(...trainRes.map(Math.abs)) * 100).toFixed(1)}%`,
)
for (const arm of arms) {
  const rs = residualRows(train.filter((x) => x.arm === arm)).map(
    (r) => r.pred / r.obs - 1,
  )
  lines.push(
    `- ${arm}: median |err| ${(median(rs.map(Math.abs)) * 100).toFixed(1)}%, worst ${(Math.max(...rs.map(Math.abs)) * 100).toFixed(1)}%`,
  )
}
lines.push(
  '',
  '| training config | arm | observed ms | predicted ms | error |',
  '|---|---|---|---|---|',
)
for (const r of residualRows(train)) {
  const e = r.pred / r.obs - 1
  if (Math.abs(e) > 0.15)
    lines.push(
      `| ${r.config} | ${r.arm} | ${r.obs.toFixed(3)} | ${r.pred.toFixed(3)} | ${(e * 100).toFixed(1)}% |`,
    )
}

lines.push(
  '',
  '| held-out config | arm | observed ms | predicted ms | error | 95% CI |',
  '|---|---|---|---|---|---|',
)
residualRows(test).forEach((r, i) => {
  const [lo, hi] = ci(bootErr.map((e) => e[i]))
  lines.push(
    `| ${r.config} | ${r.arm} | ${r.obs.toFixed(3)} | ${r.pred.toFixed(3)} | ${((r.pred / r.obs - 1) * 100).toFixed(1)}% | ${(lo * 100).toFixed(1)} – ${(hi * 100).toFixed(1)}% |`,
  )
})
const hoAbs = residualRows(test).map((r) => Math.abs(r.pred / r.obs - 1))
if (hoAbs.length)
  lines.push(
    '',
    `Held-out: median |err| ${(median(hoAbs) * 100).toFixed(1)}%, max |err| ${(Math.max(...hoAbs) * 100).toFixed(1)}%`,
  )

// A/A control: same arm in two slots of the same round.
const aaRatios: number[] = []
for (const r of timesAll.filter((x) => x.label.endsWith('~aa'))) {
  const a = timesAll.find(
    (x) => x.config === r.config && x.round === r.round && x.label === r.arm,
  )
  if (a) aaRatios.push(pageStat(r.times) / pageStat(a.times))
}
if (aaRatios.length) {
  const bootMed: number[] = []
  for (let i = 0; i < bootIterations; i++)
    bootMed.push(
      median(
        aaRatios.map(() => aaRatios[Math.floor(rand() * aaRatios.length)]),
      ),
    )
  const [lo, hi] = ci(bootMed)
  lines.push(
    '',
    `A/A (${aaRatios.length} pairs): median ratio ${median(aaRatios).toFixed(3)} [${lo.toFixed(3)}, ${hi.toFixed(3)}], p10–p90 ${quantile(aaRatios, 0.1).toFixed(3)}–${quantile(aaRatios, 0.9).toFixed(3)}`,
  )
}

// Drift check: second half of each page against its first half.
const drift = timesAll.map((r) => {
  const h = Math.floor(r.times.length / 2)
  return pageStat(r.times.slice(h)) / pageStat(r.times.slice(0, h))
})
lines.push(
  `Drift (second half / first half, ${drift.length} pages): median ${median(drift).toFixed(3)}, p10–p90 ${quantile(drift, 0.1).toFixed(3)}–${quantile(drift, 0.9).toFixed(3)}`,
)

console.log(lines.join('\n'))
if (jsonOut)
  writeFileSync(
    jsonOut,
    JSON.stringify(
      Object.fromEntries(terms.map((t, j) => [t.name, beta[j]])),
      null,
      2,
    ) + '\n',
  )
