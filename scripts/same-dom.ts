// Usage: [VERSIONS=9.3.0,9.3.0-tuned,use-store,use-store-sync] [STEP=1]
//        tsx scripts/same-dom.ts <scenario> <dispatch count>...
// Snapshots #root of each version at the same dispatch counts and reports
// whether every version matches the first, to check that ports render the
// same UI. The snapshot is the markup plus live form state (input values and
// checked aren't attributes); SAME_DOM_TEXT=1 compares innerText instead.
//
// STEP=1 is for timer-driven scenarios: setInterval is replaced by a virtual
// clock, and the page's interval callbacks are fired in due order until the
// count is reached, then the page is left to settle (transitions included)
// before the snapshot. Without it the driver runs on real timers and a fast
// one can overshoot the count before the snapshot. Math.random is seeded the
// same in every arm of a --use-store build, so the dice match too.
// Needs a `--use-store` build in dist/ (or BENCH_DIST).
import path from 'path'
import playwright from 'playwright'
import { runServer } from '../utils/server'

const [scenario, ...counts] = process.argv.slice(2)
const port = Number(process.env.BENCH_PORT || 9321)
const versions = (process.env.VERSIONS || '9.3.0,use-store').split(',')
const step = process.env.STEP === '1'
const settleMs = Number(process.env.SETTLE_MS || 300)

const virtualIntervals = `
(() => {
  const timers = []
  // Date.now follows the virtual clock, so timestamps in the UI match.
  let clock = 0
  Date.now = () => 1700000000000 + clock
  window.setInterval = (fn, ms) => { timers.push({ fn, ms: ms || 1, due: ms || 1 }); return timers.length }
  window.clearInterval = (id) => { if (timers[id - 1]) timers[id - 1].fn = null }
  window.__fireNextInterval = () => {
    let next = null
    for (const t of timers) if (t.fn && (!next || t.due < next.due)) next = t
    if (!next) return false
    clock = next.due
    next.due += next.ms
    next.fn()
    return true
  }
})()
`

const snapshot = `(() => {
  const root = document.getElementById('root')
  if (${process.env.SAME_DOM_TEXT === '1'}) return root.innerText
  const fields = [...root.querySelectorAll('input, textarea, select')]
    .map((el) => String(el.type === 'checkbox' ? el.checked : el.value))
    .join('|')
  return root.innerHTML + '\\n#fields ' + fields
})()`

async function main() {
  const server = await runServer(port, path.resolve(process.env.BENCH_DIST || 'dist'))
  const browser = await playwright.chromium.launch({
    channel: process.env.BENCH_CHROME_CHANNEL || undefined,
  })
  const out: Record<string, { count: number; html: string }[]> = {}
  for (const v of versions) {
    const page = await browser.newPage()
    if (step) await page.addInitScript({ content: virtualIntervals })
    await page.goto(`http://localhost:${port}/${v}/${scenario}/`)
    if (step) await page.waitForTimeout(settleMs)
    // STEP counts are dispatches after load (mount effects can dispatch).
    const baseline: number = step ? await page.evaluate('window.getDispatchStats().count') : 0
    out[v] = []
    for (const n of counts.map(Number)) {
      const count: number = step
        ? await page.evaluate(`(() => {
            let guard = 1e6
            while (window.getDispatchStats().count < ${baseline + n} && guard-- > 0)
              if (!window.__fireNextInterval()) break
            return window.getDispatchStats().count - ${baseline}
          })()`)
        : await page.evaluate(`(async () => {
            while (window.getDispatchStats().count < ${n}) await new Promise((r) => setTimeout(r, 1))
            return window.getDispatchStats().count
          })()`)
      await page.waitForTimeout(step ? settleMs : 15)
      out[v].push({ count, html: await page.evaluate(snapshot) })
    }
    await page.close()
  }
  const [first, ...rest] = versions
  counts.forEach((n, i) => {
    const a = out[first][i]
    const verdicts = rest.map((v) => {
      const b = out[v][i]
      if (a.html === b.html) return `${v} IDENTICAL`
      let d = 0
      while (d < a.html.length && a.html[d] === b.html[d]) d++
      return `${v} DIFF at ${d}: ${JSON.stringify(a.html.slice(Math.max(0, d - 40), d + 60))} vs ${JSON.stringify(b.html.slice(Math.max(0, d - 40), d + 60))}`
    })
    const countsNote = versions.map((v) => out[v][i].count).join('/')
    console.log(`${scenario} @${n} (counts ${countsNote}, len ${a.html.length}): ${verdicts.join('; ')}`)
  })
  await browser.close()
  server.close()
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
