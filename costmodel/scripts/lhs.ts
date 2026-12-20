// Generates a space-filling (Latin hypercube) cost-model plan.
//   tsx costmodel/scripts/lhs.ts --out <plan name or file> [--k 40] [--heldOut 10] [--seed 20261217]
// Each axis range is split into k equal slices (log scale where noted); every
// config gets one slice per axis, with the slice order shuffled per axis, so
// each axis is covered evenly and the axes vary together. A random subset of
// the generated configs is held out of the fit. A fixed bail ladder (m=1, w=1)
// at increasing N is added to measure per-fiber bailout cost against N.
import fs from 'fs-extra'
import path from 'path'
import { plansDir } from './paths'

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 ? process.argv[i + 1] : fallback
}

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

const k = Number(arg('k', '40'))
const heldOutCount = Number(arg('heldOut', '10'))
const rand = mulberry32(Number(arg('seed', '20261217')))

function shuffle<T>(xs: T[]): T[] {
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[xs[i], xs[j]] = [xs[j], xs[i]]
  }
  return xs
}

const axes = ['n', 'm', 'w', 's', 'g', 'u'] as const
type Axis = (typeof axes)[number]
const unit: Record<Axis, number[]> = {} as Record<Axis, number[]>
for (const axis of axes) {
  unit[axis] = shuffle(Array.from({ length: k }, (_, i) => i)).map(
    (slice) => (slice + rand()) / k,
  )
}

const logScale = (t: number, lo: number, hi: number) =>
  Math.exp(Math.log(lo) + t * (Math.log(hi) - Math.log(lo)))

const configs: Record<string, string | number>[] = []
for (let i = 0; i < k; i++) {
  const n = Math.round(logScale(unit.n[i], 500, 16000))
  const m = Math.max(
    1,
    Math.round(logScale(unit.m[i], 1, Math.min(400, n / 5))),
  )
  const w = Math.round(logScale(unit.w[i], 1, 16))
  const s = Math.round(logScale(unit.s[i], 1, 32))
  const g = Math.round(logScale(unit.g[i], 1, Math.min(200, n / 10)))
  const u = Math.round(unit.u[i] * 8000)
  configs.push({ name: `L${String(i).padStart(2, '0')}`, n, m, w, s, g, u })
}
const heldOut = shuffle(configs.map((c) => String(c.name)))
  .slice(0, heldOutCount)
  .sort()

const bail = [500, 1000, 2000, 4000, 8000, 16000, 32000].map((n) => ({
  name: `B${n}`,
  n,
  m: 1,
  w: 1,
  s: 1,
  g: 1,
  u: 0,
}))

const plan = {
  arms: ['rr-scan', 'rr-signals', 'store-exact', 'context-coarse'],
  aa: 'rr-scan',
  base: { n: 2000, m: 20, w: 4, s: 1, g: 1, u: 0 },
  configs: [...configs, ...bail],
  heldOut,
  // The signals mutant reads every row in every selector (N·(N+u) tracked reads
  // per dispatch), so mutants run only on small configs.
  mutants: ['B500', 'B1000'],
  timing: { warm: 200, minMs: 4000, minD: 60, maxD: 300 },
  count: { warm: 60, dcount: 20 },
}
const out = arg('out', 'lhs')!
const outFile =
  /[\\/]/.test(out) || out.endsWith('.json')
    ? out
    : path.join(plansDir, `${out}.json`)
fs.writeJsonSync(outFile, plan, { spaces: 2 })
console.log(`wrote ${outFile}`)
console.log(
  configs
    .map((c) => `${c.name} n${c.n} m${c.m} w${c.w} s${c.s} g${c.g} u${c.u}`)
    .join('\n'),
)
console.log('heldOut', heldOut.join(' '))
