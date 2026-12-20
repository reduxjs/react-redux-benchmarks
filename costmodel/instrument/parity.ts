// Usage: pnpm exec tsx costmodel/instrument/parity.ts <costmeter-*.json>...
// Compares the DevTools-hook cost meter with the instrumented React counts
// for the same update groups (costmodel/meter/run.ts output from an
// instrumented build). Prints, per scenario and pair, the per-update means
// and how many records match exactly, then the phase times.
import fs from 'fs'

interface CmRecord {
  t: Record<string, number>
  ms: Record<string, number>
  counts: Record<string, number>
  discarded: Record<string, number>
}
interface MeterRecord {
  key: string
  spanMs: number
  cm?: CmRecord | null
  [k: string]: unknown
}
interface Result {
  scenario: string
  version: string
  instrument: { mode: string; crossOriginIsolated: boolean } | null
  records: MeterRecord[]
}

// meter key, instrumented counter, whether discarded render work is removed
const PAIRS: [string, string, boolean][] = [
  ['visited', 'completed', true],
  ['rendered', 'rendered', true],
  ['bailed', 'bailed', true],
  ['mounted', 'mounted', true],
  ['hostVisited', 'hostCompleted', true],
  ['hostUpdates', 'hostUpdates', true],
  ['otherVisited', 'otherCompleted', true],
  ['commits', 'commits', false],
  ['checks', 'notifyChecks', false],
]

const num = (v: unknown): number => (typeof v === 'number' ? v : 0)
const f = (x: number, d = 1) => x.toFixed(d)

for (const file of process.argv.slice(2)) {
  const results: Result[] = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const r of results) {
    const recs = r.records.filter((x) => x.cm)
    console.log(
      `\n### ${r.scenario} (${r.version}), ${recs.length} of ${r.records.length} records with instrumentation, mode ${r.instrument?.mode}, crossOriginIsolated ${r.instrument?.crossOriginIsolated}`,
    )
    if (!recs.length) continue
    console.log(
      '\n| meter | instrumented | meter mean | instrumented mean | exact records | discarded mean |',
    )
    console.log('|---|---|---|---|---|---|')
    for (const [mk, ck, dropDiscarded] of PAIRS) {
      let ms = 0
      let cs = 0
      let ds = 0
      let exact = 0
      const misses: string[] = []
      for (const x of recs) {
        const cm = x.cm!
        const d = dropDiscarded ? num(cm.discarded[ck]) : 0
        const m = num(x[mk])
        const c = num(cm.counts[ck]) - d
        ms += m
        cs += c
        ds += d
        if (m === c) exact++
        else if (misses.length < 3) misses.push(`${x.key}: ${m} vs ${c}`)
      }
      const n = recs.length
      console.log(
        `| ${mk} | ${ck} | ${f(ms / n)} | ${f(cs / n)} | ${exact}/${n}${misses.length ? ` (${misses.join('; ')})` : ''} | ${f(ds / n)} |`,
      )
    }
    const keys = Object.keys(recs[0].cm!.counts)
    const means = keys
      .map(
        (k) =>
          `${k} ${f(recs.reduce((s, x) => s + num(x.cm!.counts[k]), 0) / recs.length)}`,
      )
      .join(', ')
    console.log(`\nAll counters, mean per update: ${means}`)
    const msKeys = Object.keys(recs[0].cm!.ms)
    console.log(
      `Phase ms, mean per update: ${msKeys.map((k) => `${k} ${f(recs.reduce((s, x) => s + x.cm!.ms[k], 0) / recs.length, 4)}`).join(', ')}; meter span ${f(recs.reduce((s, x) => s + x.spanMs, 0) / recs.length, 4)}`,
    )
    const sample = recs[recs.length - 1]
    const t0 = sample.cm!.t.writeStart || sample.cm!.t.renderStart
    console.log(
      `Sample "${sample.key}" marks (ms after writeStart): ${Object.entries(
        sample.cm!.t,
      )
        .map(([k, v]) => `${k} ${v ? f(v - t0, 4) : '–'}`)
        .join(', ')}`,
    )
  }
}
