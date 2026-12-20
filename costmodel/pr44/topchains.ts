import { Glob } from 'bun'
const [dir, scenario, version, topN] = process.argv.slice(2)
const acc: Record<string, number> = {}
let n = 0
for await (const f of new Glob(`${scenario}_${version}_r*.cpuprofile`).scan(
  dir,
)) {
  if (n++) break
  const p = JSON.parse(await Bun.file(`${dir}/${f}`).text())
  const j = JSON.parse(
    await Bun.file(`${dir}/${f.replace('.cpuprofile', '.json')}`).text(),
  )
  const d = j.dispatch.count
  const nodes = new Map(p.nodes.map((x: any) => [x.id, x]))
  const parent = new Map<number, number>()
  for (const x of p.nodes) for (const c of x.children ?? []) parent.set(c, x.id)
  const self = new Map<number, number>()
  p.samples.forEach((id: number, i: number) =>
    self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i + 1] ?? 0) / 1000),
  )
  for (const [id, ms] of self) {
    const x: any = nodes.get(id)
    const chain: string[] = []
    let cur: number | undefined = id
    while (cur !== undefined && chain.length < 6) {
      const y: any = nodes.get(cur)
      chain.push(
        (y.callFrame.functionName || '(anon)') +
          '@' +
          (y.callFrame.url.split('/').pop() || '').slice(0, 18),
      )
      cur = parent.get(cur)
    }
    const k = chain.join(' < ')
    acc[k] = (acc[k] ?? 0) + ms / d
  }
}
for (const [k, v] of Object.entries(acc)
  .sort((a, b) => b[1] - a[1])
  .slice(0, Number(topN)))
  console.log(v.toFixed(3).padStart(7), k)
