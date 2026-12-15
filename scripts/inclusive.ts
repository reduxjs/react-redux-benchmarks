// usage: bun inclusive.ts <fn1,fn2,...> <profile...>
const [fnArg, ...files] = process.argv.slice(2)
const names = fnArg.split(',')
const totals: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]))
for (const f of files) {
  const p = JSON.parse(await Bun.file(f).text())
  const nodes = new Map<number, { name: string; children: number[]; self: number }>()
  for (const n of p.nodes) nodes.set(n.id, { name: n.callFrame.functionName, children: n.children ?? [], self: 0 })
  const dts: number[] = p.timeDeltas
  for (let i = 0; i < p.samples.length; i++) {
    const n = nodes.get(p.samples[i])
    if (n) n.self += (dts[i + 1] ?? 0) / 1000
  }
  const walk = (id: number, active: Set<string>) => {
    const n = nodes.get(id)!
    const added = names.includes(n.name) && !active.has(n.name)
    if (added) active.add(n.name)
    for (const a of active) totals[a] += n.self
    for (const c of n.children) walk(c, active)
    if (added) active.delete(n.name)
  }
  walk(p.nodes[0].id, new Set())
}
for (const n of names) console.log(n.padEnd(28), (totals[n] / files.length).toFixed(1), 'ms/profile')
