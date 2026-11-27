// Usage: bun profdiff.ts --a f1.cpuprofile[,f2] --b g1.cpuprofile[,g2] [--top 40] [--filter react-redux]
// Aggregates self and inclusive time per function (key = module basename + function name),
// averaged over the given profiles, and prints the B - A diff.
import fs from 'fs'
import path from 'path'

interface CallFrame { functionName: string; url: string; lineNumber: number }
interface ProfileNode { id: number; callFrame: CallFrame; children?: number[] }
interface Profile { nodes: ProfileNode[]; samples: number[]; timeDeltas: number[] }

const args = process.argv.slice(2)
const opt = (name: string, dflt = '') =>
  args.includes(name) ? args[args.indexOf(name) + 1] : dflt
const filesA = opt('--a').split(',').filter(Boolean)
const filesB = opt('--b').split(',').filter(Boolean)
const topN = Number(opt('--top', '40'))
const filter = opt('--filter', '')

interface Agg { self: Map<string, number>; incl: Map<string, number>; modules: Map<string, number>; total: number }

function moduleOf(url: string) {
  if (!url) return '(native)'
  return path.basename(url.split('?')[0])
}

function load(file: string): Agg {
  const p: Profile = JSON.parse(fs.readFileSync(file, 'utf8'))
  const byId = new Map(p.nodes.map((n) => [n.id, n]))
  const parent = new Map<number, number>()
  for (const n of p.nodes) for (const c of n.children ?? []) parent.set(c, n.id)
  const keyOf = (n: ProfileNode) =>
    `${moduleOf(n.callFrame.url)}:${n.callFrame.functionName || '(anon)'}`
  const self = new Map<string, number>()
  const incl = new Map<string, number>()
  const modules = new Map<string, number>()
  let total = 0
  const ancestorKeys = new Map<number, string[]>()
  const ancestors = (id: number): string[] => {
    let cached = ancestorKeys.get(id)
    if (cached) return cached
    const keys = new Set<string>()
    let cur: number | undefined = id
    while (cur !== undefined) {
      keys.add(keyOf(byId.get(cur)!))
      cur = parent.get(cur)
    }
    cached = [...keys]
    ancestorKeys.set(id, cached)
    return cached
  }
  for (let i = 0; i < p.samples.length; i++) {
    const id = p.samples[i]
    const d = (p.timeDeltas[i] ?? 0) / 1000
    const n = byId.get(id)!
    const name = n.callFrame.functionName
    if (name === '(idle)' || name === '(program)' || name === '(root)') continue
    total += d
    const k = keyOf(n)
    self.set(k, (self.get(k) ?? 0) + d)
    const m = moduleOf(n.callFrame.url)
    modules.set(m, (modules.get(m) ?? 0) + d)
    for (const a of ancestors(id)) incl.set(a, (incl.get(a) ?? 0) + d)
  }
  return { self, incl, modules, total }
}

function avg(files: string[]): Agg {
  const aggs = files.map(load)
  const out: Agg = { self: new Map(), incl: new Map(), modules: new Map(), total: 0 }
  for (const a of aggs) {
    out.total += a.total / aggs.length
    for (const f of ['self', 'incl', 'modules'] as const)
      for (const [k, v] of a[f]) out[f].set(k, (out[f].get(k) ?? 0) + v / aggs.length)
  }
  return out
}

const A = avg(filesA)
const B = filesB.length ? avg(filesB) : undefined
const fmt = (n: number) => n.toFixed(1).padStart(8)

console.log(`non-idle ms: A=${A.total.toFixed(1)}${B ? ` B=${B.total.toFixed(1)} Δ=${(B.total - A.total).toFixed(1)}` : ''}`)
console.log('\n== modules (self ms)')
const mods = new Set([...A.modules.keys(), ...(B?.modules.keys() ?? [])])
for (const m of [...mods].sort((x, y) => (B?.modules.get(y) ?? A.modules.get(y)!) - (B?.modules.get(x) ?? A.modules.get(x)!)).slice(0, 12))
  console.log(`${fmt(A.modules.get(m) ?? 0)}${B ? fmt(B.modules.get(m) ?? 0) + fmt((B.modules.get(m) ?? 0) - (A.modules.get(m) ?? 0)) : ''}  ${m}`)

for (const f of ['self', 'incl'] as const) {
  const keys = new Set([...A[f].keys(), ...(B?.[f].keys() ?? [])])
  const rows = [...keys]
    .filter((k) => !filter || k.includes(filter))
    .map((k) => ({ k, a: A[f].get(k) ?? 0, b: B?.[f].get(k) ?? 0 }))
  console.log(`\n== top ${f} (A, B, B-A ms)`)
  for (const r of rows.sort((x, y) => Math.max(y.a, y.b) - Math.max(x.a, x.b)).slice(0, topN))
    console.log(`${fmt(r.a)}${B ? fmt(r.b) + fmt(r.b - r.a) : ''}  ${r.k}`)
  if (B) {
    console.log(`\n== biggest ${f} gains B-A`)
    for (const r of rows.sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, 20))
      console.log(`${fmt(r.a)}${fmt(r.b)}${fmt(r.b - r.a)}  ${r.k}`)
  }
}
