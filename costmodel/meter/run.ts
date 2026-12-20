// Usage: [VERSIONS=9.3.0] [SKIP=3] [SECONDS=8] [OUT=dir] [LOCALITY=1]
//        pnpm exec tsx costmodel/meter/run.ts <scenario>...
// Loads each built scenario (dist/<version>/<scenario>/) with the cost meter
// (costmodel/meter/meter.js) injected before the app, skips SKIP seconds after
// load, then records SECONDS of updates and prints one table per scenario:
// per update kind, the mean counts, the estimated cost from the meter's unit
// costs, and the observed span with the meter's own walk time subtracted.
// The scenario must pass its store through renderApp (src/common/index.tsx),
// which calls window.__COST_METER__.attachStore.
// With an instrumented build (COSTMODEL_INSTRUMENT, costmodel/instrument),
// each record carries the instrumentation record as `cm`; parity.ts compares
// the two.
import fs from 'fs'
import path from 'path'
import playwright from 'playwright'
import { runServer } from '../../utils/server'

const scenarios = process.argv.slice(2)
const port = Number(process.env.BENCH_PORT || 9331)
const versions = (process.env.VERSIONS || '9.3.0').split(',')
const skip = Number(process.env.SKIP || 3)
const seconds = Number(process.env.SECONDS || 8)
const outDir = process.env.OUT
const locality = Number(process.env.LOCALITY || 1)
const meterSource = fs.readFileSync(path.join(__dirname, 'meter.js'), 'utf8')

interface Kind {
  key: string
  updates: number
  mean: Record<string, number>
  estUs: Record<string, number>
  spanMs: number
  ratios: Record<string, number | null>
  renderedBy: [string, number][]
}
interface Summary {
  kinds: Kind[]
  strayMutations: number
}

const f = (x: number | null | undefined, d = 1) =>
  x === null || x === undefined ? '–' : x.toFixed(d)

function table(scenario: string, version: string, s: Summary, wallS: number) {
  const lines = [
    `### ${scenario} (${version}), ${seconds} s window`,
    '',
    '| Update | n/s | checks | rendered | bailed | mounted | host visited | DOM | est µs (check / render / bail / host / dom) | span ms (reduce / notify / rest) | µs per check | commits in notify | checks/render |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ]
  for (const k of s.kinds.slice(0, 6)) {
    const m = k.mean
    const e = k.estUs
    lines.push(
      `| ${k.key} | ${f(k.updates / wallS)} | ${f(m.checks)} | ${f(m.rendered)} | ${f(m.bailed)} | ${f(m.mounted)} | ${f(m.hostVisited)} | ${f(m.domMutations)} | ${f(e.total, 0)} (${f(e.check, 0)} / ${f(e.render, 0)} / ${f(e.bail, 0)} / ${f(e.host, 0)} / ${f(e.dom, 0)}) | ${f(k.spanMs, 2)} (${f(m.reduceMs, 2)} / ${f(m.notifyMs, 2)} / ${f(k.ratios.restMs, 2)}) | ${f(k.ratios.usPerCheck, 2)} | ${f(m.commitsInNotify)} | ${f(k.ratios.checksPerRender)} |`,
    )
  }
  const top = s.kinds[0]
  if (top?.renderedBy.length)
    lines.push(
      '',
      `Rendered per "${top.key}": ` +
        top.renderedBy.map(([n, c]) => `${n} ${f(c)}`).join(', '),
    )
  return lines.join('\n')
}

async function main() {
  const server = await runServer(
    port,
    path.resolve(process.env.BENCH_DIST || 'dist'),
  )
  const browser = await playwright.chromium.launch()
  const results: unknown[] = []
  for (const scenario of scenarios) {
    for (const version of versions) {
      const context = await browser.newContext()
      await context.addInitScript({
        content: `window.__COST_METER_OPTIONS__ = { locality: ${locality} };\n${meterSource}`,
      })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto(`http://localhost:${port}/${version}/${scenario}/`)
      await page.waitForTimeout(skip * 1000)
      const attached = await page.evaluate(
        '!!window.__COST_METER__ && window.__COST_METER__.records().length > 0',
      )
      await page.evaluate('window.__COST_METER__.reset()')
      const t0 = Date.now()
      await page.waitForTimeout(seconds * 1000)
      const summary = (await page.evaluate(
        'window.__COST_METER__.summary()',
      )) as Summary
      const records = await page.evaluate(
        'window.__COST_METER__.records().slice(-200)',
      )
      const instrument = await page.evaluate(
        'window.__CM__ ? window.__CM__.info() : null',
      )
      const wallS = (Date.now() - t0) / 1000
      await context.close()
      results.push({
        scenario,
        version,
        wallS,
        attached,
        instrument,
        errors,
        summary,
        records,
      })
      console.log(table(scenario, version, summary, wallS))
      if (instrument)
        console.log(
          '\nInstrumented React:',
          JSON.stringify(instrument).slice(0, 300),
        )
      if (errors.length) console.log('\nPage errors:', errors.slice(0, 3))
      console.log('')
    }
  }
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true })
    fs.writeFileSync(
      path.join(outDir, `costmeter-${Date.now()}.json`),
      JSON.stringify(results, null, 1),
    )
  }
  await browser.close()
  server.close()
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
