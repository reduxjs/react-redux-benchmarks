/**
 * Joint fit of the cost model with a locality factor, pooled over several runs.
 *
 * Usage: bun costmodel/scripts/fitjoint.ts [dataRoot] [--boot 500] [--k 1] [--sets lhs1,lad1,...]
 * dataRoot defaults to the shared runs folder (costmodel/runs in the main checkout).
 *
 * The locality factor is L = 1 + λ[arm]·p, where p is the fraction of neighbouring
 * row pairs (i, i+1) whose last renders were not consecutive allocations. p is computed
 * by replaying each page's update plan (same PRNG and plan as driver.ts): mount
 * allocates rows in index order, every render (scramble pass, warmup, timed dispatch)
 * re-allocates the rows it touches in index order, and p is averaged over the timed
 * dispatches. context-coarse re-renders every row in index order each dispatch, so its
 * p is 0. For the scramble runs p comes out close to 1 − (1 − f)², the shape of the
 * fraction-scrambled curve.
 *
 * Forms compared:
 *   base   no locality term
 *   bail   L multiplies only the bail term:            + λ[arm]·c_bail·B·p
 *   mount  L multiplies every per-mounted-row term:     + λ[arm]·(c_copy·S + c_check·Q + c_unit·Q·s + c_bail·B)·p
 * Held-out error is reported on the lhs1 held-out configs and by leaving each run out.
 */
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { runsDir } from './paths'

type Summary = { mean: number }
type Params = Record<string, number | string | boolean>
type CountRecord = {
  config: string
  arm: string
  mutant?: boolean
  params: Params
  counts: Record<string, Summary>
}
type TimeRecord = {
  config: string
  label: string
  arm: string
  round: number
  times: number[]
  params: Params
}

const args = process.argv.slice(2)
const root = args[0] && !args[0].startsWith('--') ? args[0] : runsDir
const flag = (name: string, fallback: string) => {
  const i = args.indexOf(`--${name}`)
  return i >= 0 ? args[i + 1] : fallback
}
const bootIterations = Number(flag('boot', '500'))
const pairTolerance = Number(flag('k', '1'))
const sets = flag(
  'sets',
  'lhs1,lad1,cluster1,gap1,nspread1,layout1,frac1',
).split(',')
const json = args.includes('--json')

const readJsonl = <T>(file: string): T[] =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as T)

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const num = (p: Params, k: string, d: number) =>
  p[k] === undefined ? d : Number(p[k])

/** Mirrors planUpdates and planScramble in costmodel/app/driver.ts. */
function scatteredPairs(p: Params, timed: number): number {
  const n = num(p, 'n', 2000)
  const m = Math.min(num(p, 'm', 20), n)
  const warm = num(p, 'warm', 60)
  const cluster = num(p, 'cluster', 0)
  const gap = num(p, 'gap', 1)
  const scramble = num(p, 'scramble', 0)
  const scrambleM = num(p, 'scrambleM', 100)
  const scrambleFrac = num(p, 'scrambleFrac', 1)
  const seed = num(p, 'seed', 1)
  const stamp = new Float64Array(n)
  for (let i = 0; i < n; i++) stamp[i] = i
  let clock = n
  const broken = (i: number) =>
    Math.abs(stamp[i + 1] - stamp[i]) > pairTolerance ? 1 : 0
  let brokenCount = 0
  const touch = (rows: Int32Array | number[]) => {
    const sorted = Array.from(rows).sort((a, b) => a - b)
    const pairs = new Set<number>()
    for (const r of sorted) {
      if (r > 0) pairs.add(r - 1)
      if (r < n - 1) pairs.add(r)
    }
    for (const q of pairs) brokenCount -= broken(q)
    for (const r of sorted) stamp[r] = clock++
    for (const q of pairs) brokenCount += broken(q)
  }
  if (scramble > 0) {
    const order = new Int32Array(n)
    for (let i = 0; i < n; i++) order[i] = i
    if (scramble === 2) {
      const rand = mulberry32(seed ^ 0x5eed)
      for (let i = n - 1; i > 0; i--) {
        const k = Math.floor(rand() * (i + 1))
        const t = order[i]
        order[i] = order[k]
        order[k] = t
      }
    }
    const count = Math.round(n * Math.min(1, Math.max(0, scrambleFrac)))
    const size = Math.max(1, scrambleM)
    for (let i = 0; i < count; i += size)
      touch(order.slice(i, Math.min(count, i + size)))
  }
  const rand = mulberry32(seed)
  const perm = new Int32Array(n)
  for (let i = 0; i < n; i++) perm[i] = i
  const next = () => {
    const idxs = new Int32Array(m)
    if (cluster === 1 || cluster === 3) {
      const g = cluster === 3 ? Math.max(1, gap) : 1
      const span = (m - 1) * g + 1
      const start = Math.floor(rand() * Math.max(1, n - span + 1))
      for (let j = 0; j < m; j++) idxs[j] = (start + j * g) % n
      return idxs
    }
    for (let j = 0; j < m; j++) {
      const k = j + Math.floor(rand() * (n - j))
      const t = perm[j]
      perm[j] = perm[k]
      perm[k] = t
      idxs[j] = perm[j]
    }
    return idxs
  }
  for (let d = 0; d < warm; d++) touch(next())
  let sum = 0
  for (let d = 0; d < timed; d++) {
    sum += n > 1 ? brokenCount / (n - 1) : 0
    touch(next())
  }
  return timed ? sum / timed : 0
}

type Cell = {
  set: string
  config: string
  arm: string
  counts: Record<string, number>
  params: Params
  p: number
  rounds: number[]
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const quantile = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b)
  const pos = (s.length - 1) * q
  const lo = Math.floor(pos)
  const hi = Math.ceil(pos)
  return s[lo] + (s[hi] - s[lo]) * (pos - lo)
}
const median = (xs: number[]) => quantile(xs, 0.5)

const cells: Cell[] = []
const pCache = new Map<string, number>()
for (const set of sets) {
  const dir = path.join(root, set)
  if (!existsSync(path.join(dir, 'counts.jsonl'))) continue
  const counts = readJsonl<CountRecord>(path.join(dir, 'counts.jsonl')).filter(
    (r) => !r.mutant,
  )
  const times = readJsonl<TimeRecord>(path.join(dir, 'time.jsonl')).filter(
    (r) => r.label === r.arm,
  )
  for (const rec of counts) {
    const pages = times.filter(
      (t) => t.config === rec.config && t.arm === rec.arm,
    )
    if (!pages.length) continue
    let p = 0
    if (rec.arm !== 'context-coarse') {
      const ps = pages.map((t) => {
        const key =
          JSON.stringify({ ...t.params, arm: '' }) + '|' + t.times.length
        if (!pCache.has(key))
          pCache.set(key, scatteredPairs(t.params, t.times.length))
        return pCache.get(key)!
      })
      p = mean(ps)
    }
    cells.push({
      set,
      config: rec.config,
      arm: rec.arm,
      counts: Object.fromEntries(
        Object.entries(rec.counts).map(([k, v]) => [k, v.mean]),
      ),
      params: pages[0].params,
      p,
      rounds: pages.map((t) => mean(t.times)),
    })
  }
}
const arms = [...new Set(cells.map((c) => c.arm))]
const lhsPlan = path.join(root, 'lhs1', 'plan.json')
const lhsHeld = new Set<string>(
  existsSync(lhsPlan)
    ? (JSON.parse(readFileSync(lhsPlan, 'utf8')).heldOut ?? [])
    : [],
)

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

const c = (x: Cell, k: string) => x.counts[k] ?? 0
const checks = (x: Cell) => (x.arm === 'rr-scan' ? c(x, 'checks') : 0)
type Term = { name: string; value: (x: Cell) => number }
const baseTerms: Term[] = [
  ...arms.map((a) => ({
    name: `c0[${a}]`,
    value: (x: Cell) => (x.arm === a ? 1 : 0),
  })),
  { name: 'check[rr-scan]', value: checks },
  ...arms.map((a) => ({
    name: `row[${a}]`,
    value: (x: Cell) => (x.arm === a ? c(x, 'rendered') : 0),
  })),
  { name: 'unit (derive)', value: (x) => c(x, 'deriveUnits') },
  { name: 'copy (slot)', value: (x) => c(x, 'slotsCopied') },
  { name: 'bail (fiber)', value: (x) => c(x, 'bailed') },
  { name: 'host (fiber)', value: (x) => c(x, 'hostVisited') },
  { name: 'dom (mutation)', value: (x) => c(x, 'domMutations') },
]
const idx = (name: string) => baseTerms.findIndex((t) => t.name === name)
const locArms = arms.filter((a) => a !== 'context-coarse')

type Form = 'base' | 'bail' | 'mount'
type Model = { beta: number[]; lambda: Record<string, number> }

/** Per-mounted-row work of one cell under fitted unit costs, for the 'mount' form. */
const mountedWork = (beta: number[], x: Cell) =>
  beta[idx('check[rr-scan]')] * checks(x) +
  (x.arm === 'rr-scan' ? beta[idx('unit (derive)')] * c(x, 'deriveUnits') : 0) +
  beta[idx('copy (slot)')] * c(x, 'slotsCopied') +
  beta[idx('bail (fiber)')] * c(x, 'bailed')

function fit(cs: Cell[], ys: number[], form: Form): Model {
  const w = ys.map((y) => 1 / (y * y))
  if (form === 'base')
    return {
      beta: wls(
        cs.map((x) => baseTerms.map((t) => t.value(x))),
        ys,
        w,
      ),
      lambda: {},
    }
  if (form === 'bail') {
    const X = cs.map((x) => [
      ...baseTerms.map((t) => t.value(x)),
      ...locArms.map((a) => (x.arm === a ? c(x, 'bailed') * x.p : 0)),
    ])
    const b = wls(X, ys, w)
    const beta = b.slice(0, baseTerms.length)
    const bail = beta[idx('bail (fiber)')]
    return {
      beta,
      lambda: Object.fromEntries(
        locArms.map((a, j) => [a, b[baseTerms.length + j] / bail]),
      ),
    }
  }
  // 'mount': alternate between unit costs (λ fixed, locality scales the per-mounted-row columns)
  // and λ (unit costs fixed, λ enters linearly through the scaled per-mounted-row work).
  let lambda: Record<string, number> = Object.fromEntries(
    locArms.map((a) => [a, 0]),
  )
  let beta = fit(cs, ys, 'base').beta
  const scaled = new Set(['check[rr-scan]', 'copy (slot)', 'bail (fiber)'])
  for (let iter = 0; iter < 40; iter++) {
    const X = cs.map((x) => {
      const L = 1 + (lambda[x.arm] ?? 0) * x.p
      return [
        ...baseTerms.map((t) => {
          const v = t.value(x)
          if (scaled.has(t.name)) return v * L
          if (t.name === 'unit (derive)') return x.arm === 'rr-scan' ? v * L : v
          return v
        }),
      ]
    })
    beta = wls(X, ys, w)
    const resid = cs.map(
      (x, i) =>
        ys[i] - baseTerms.reduce((s, t, j) => s + beta[j] * t.value(x), 0),
    )
    const Z = cs.map((x) =>
      locArms.map((a) => (x.arm === a ? mountedWork(beta, x) * x.p : 0)),
    )
    const prev = lambda
    let lam: number[]
    try {
      lam = wls(Z, resid, w)
    } catch {
      break
    }
    lambda = Object.fromEntries(locArms.map((a, j) => [a, lam[j]]))
    if (locArms.every((a) => Math.abs(lambda[a] - prev[a]) < 1e-5)) break
  }
  return { beta, lambda }
}
function predict(model: Model, x: Cell, form: Form): number {
  const base = baseTerms.reduce((s, t, j) => s + model.beta[j] * t.value(x), 0)
  const lam = model.lambda[x.arm] ?? 0
  if (form === 'bail')
    return base + lam * model.beta[idx('bail (fiber)')] * c(x, 'bailed') * x.p
  if (form === 'mount') return base + lam * mountedWork(model.beta, x) * x.p
  return base
}

const rand = mulberry32(20261218)
const resampleMean = (xs: number[]) =>
  mean(xs.map(() => xs[Math.floor(rand() * xs.length)]))
const errStats = (es: number[]) => ({
  median: median(es.map(Math.abs)),
  max: Math.max(...es.map(Math.abs)),
})
const pct = (v: number) => (v * 100).toFixed(1) + '%'
const us = (v: number) => (v * 1000).toFixed(3)

const forms: Form[] = ['base', 'bail', 'mount']
const lines: string[] = []
lines.push(
  `# Joint locality fit (${sets.join(', ')}; ${cells.length} cells; pair tolerance ${pairTolerance}; ${bootIterations} bootstrap)`,
)

// Held-out set 1: lhs1's held-out configs, everything else trains.
const isLhsHeld = (x: Cell) => x.set === 'lhs1' && lhsHeld.has(x.config)
const train = cells.filter((x) => !isLhsHeld(x))
const test = cells.filter(isLhsHeld)
const summary: Record<string, unknown> = {}
for (const form of forms) {
  const model = fit(
    train,
    train.map((x) => mean(x.rounds)),
    form,
  )
  const trainErr = train.map(
    (x) => predict(model, x, form) / mean(x.rounds) - 1,
  )
  const testErr = test.map((x) => predict(model, x, form) / mean(x.rounds) - 1)
  const lodo: Record<string, { median: number; max: number }> = {}
  const lodoAll: number[] = []
  for (const s of sets.filter((s) => s !== 'lhs1')) {
    const tr = cells.filter((x) => x.set !== s && !isLhsHeld(x))
    const te = cells.filter((x) => x.set === s)
    if (!te.length) continue
    const m = fit(
      tr,
      tr.map((x) => mean(x.rounds)),
      form,
    )
    const es = te.map((x) => predict(m, x, form) / mean(x.rounds) - 1)
    lodo[s] = errStats(es)
    lodoAll.push(...es)
  }
  const boots: Model[] = []
  for (let i = 0; i < bootIterations; i++) {
    try {
      boots.push(
        fit(
          train,
          train.map((x) => resampleMean(x.rounds)),
          form,
        ),
      )
    } catch {}
  }
  const ci = (xs: number[]) => [quantile(xs, 0.025), quantile(xs, 0.975)]
  lines.push(
    '',
    `## Form: ${form}`,
    '',
    '| term | µs | 95% CI |',
    '|---|---|---|',
  )
  baseTerms.forEach((t, j) => {
    const [lo, hi] = ci(boots.map((b) => b.beta[j]))
    lines.push(`| ${t.name} | ${us(model.beta[j])} | ${us(lo)} – ${us(hi)} |`)
  })
  for (const a of Object.keys(model.lambda)) {
    const [lo, hi] = ci(boots.map((b) => b.lambda[a]))
    lines.push(
      `| λ[${a}] | ${model.lambda[a].toFixed(3)} | ${lo.toFixed(3)} – ${hi.toFixed(3)} |`,
    )
  }
  const tr = errStats(trainErr)
  const te = errStats(testErr)
  const lo = errStats(lodoAll)
  lines.push('', `Training: median |err| ${pct(tr.median)}, max ${pct(tr.max)}`)
  lines.push(
    `lhs1 held-out (${test.length} cells): median |err| ${pct(te.median)}, max ${pct(te.max)}`,
  )
  lines.push(
    `Leave one run out (${lodoAll.length} cells): median |err| ${pct(lo.median)}, max ${pct(lo.max)}`,
  )
  for (const [s, v] of Object.entries(lodo))
    lines.push(`- ${s}: median ${pct(v.median)}, max ${pct(v.max)}`)
  const worst = test
    .map((x, i) => ({ x, e: testErr[i] }))
    .sort((a, b) => Math.abs(b.e) - Math.abs(a.e))
    .slice(0, 5)
  lines.push(
    `Worst lhs1 held-out: ${worst.map((w) => `${w.x.config} ${w.x.arm} ${pct(w.e)}`).join('; ')}`,
  )
  summary[form] = { model, train: tr, heldOut: te, lodo: lo, lodoBySet: lodo }
}
lines.push(
  '',
  '## Scattered pair fraction p per run (non-context arms, mean over cells)',
)
for (const s of sets) {
  const ps = cells.filter((x) => x.set === s && x.arm === 'rr-scan')
  if (ps.length)
    lines.push(
      `- ${s}: ${ps.map((x) => `${x.config}=${x.p.toFixed(2)}`).join(' ')}`,
    )
}
if (json) console.log(JSON.stringify(summary))
else console.log(lines.join('\n'))
