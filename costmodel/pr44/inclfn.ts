// usage: bun inclfn.ts <dir> <scenario> <version> <fn,fn,...>
// prints inclusive ms per dispatch for each named function (counted once per sample even if recursive)
const [dir, scen, ver, fnsArg] = process.argv.slice(2)
const fns = fnsArg.split(',')
const fs = require('fs')
const files = fs
  .readdirSync(dir)
  .filter(
    (f: string) =>
      f.startsWith(`${scen}_${ver}_r`) && f.endsWith('.cpuprofile'),
  )
const acc: Record<string, number> = Object.fromEntries(fns.map((f) => [f, 0]))
let dispatches = 0
for (const f of files) {
  const prof = JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'))
  const res = JSON.parse(
    fs.readFileSync(`${dir}/${f.replace('.cpuprofile', '.json')}`, 'utf8'),
  )
  dispatches += res.dispatch.count
  const byId = new Map<number, any>(prof.nodes.map((n: any) => [n.id, n]))
  const parent = new Map<number, number>()
  for (const n of prof.nodes)
    for (const c of n.children ?? []) parent.set(c, n.id)
  const dt = prof.timeDeltas as number[]
  const cache = new Map<number, Set<string>>()
  const names = (id: number): Set<string> => {
    let s = cache.get(id)
    if (s) return s
    s = new Set<string>()
    let cur: number | undefined = id
    while (cur != null) {
      const nm = byId
        .get(cur)
        .callFrame.functionName.replace(/^(exports|import_react\d*)\./, '')
        .replace(/\d+$/, '')
      if (fns.includes(nm)) s.add(nm)
      cur = parent.get(cur)
    }
    cache.set(id, s)
    return s
  }
  prof.samples.forEach((id: number, i: number) => {
    const t = (dt[i + 1] ?? 0) / 1000
    for (const nm of names(id)) acc[nm] += t
  })
}
console.log(
  JSON.stringify({
    scen,
    ver,
    runs: files.length,
    perDispatchMs: Object.fromEntries(
      Object.entries(acc).map(([k, v]) => [k, +(v / dispatches).toFixed(4)]),
    ),
  }),
)
