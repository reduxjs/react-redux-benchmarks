// Sanity check for a use(store) port: loads the react-redux and use-store
// builds of one scenario, and for each reports page errors, console errors,
// element count and text length shortly after mount and later, and whether
// the DOM changed over the window (it should: every scenario drives updates).
//
//   BENCH_DIST=dist-x BENCH_PORT=9101 tsx scripts/verify-store.ts <scenario> [ms]
import path from 'path'
import playwright from 'playwright'
import { runServer } from '../utils/server'

const scenario = process.argv[2]
const ms = Number(process.argv[3] ?? 3000)
const distName = process.env.BENCH_DIST || 'dist'
const port = Number(process.env.BENCH_PORT || 9999)

async function main() {
  const server = await runServer(port, path.resolve(distName))
  const browser = await playwright.chromium.launch({
    channel: process.env.BENCH_CHROME_CHANNEL || 'chrome',
  })
  for (const version of (process.env.VERSIONS || '9.3.0,use-store').split(',')) {
    const page = await browser.newPage()
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning')
        errors.push(`${m.type()}: ${m.text().slice(0, 300)}`)
    })
    await page.goto(`http://localhost:${port}/${version}/${scenario}/`)
    const snap = () =>
      page.evaluate(() => {
        const root = document.getElementById('root')!
        return {
          elements: root.querySelectorAll('*').length,
          textLength: root.innerText.length,
          text: root.innerText,
        }
      })
    await page.waitForTimeout(300)
    const early = await snap()
    await page.waitForTimeout(ms)
    const late = await snap()
    const stats = await page.evaluate(() => ({
      dispatches: (window as any).getDispatchStats().count,
      renders: (window as any).renderResults.length,
    }))
    console.log(
      JSON.stringify({
        version,
        early: { elements: early.elements, textLength: early.textLength },
        late: { elements: late.elements, textLength: late.textLength },
        domChanged: early.text !== late.text,
        ...stats,
        errors: [...new Set(errors)].slice(0, 10),
        sample: late.text.slice(0, 200).replace(/\s+/g, ' '),
      }),
    )
    await page.close()
  }
  await browser.close()
  server.close()
}
main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1) })
