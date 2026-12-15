// Usage: [VERSIONS=9.3.0,9.3.0-tuned,use-store,use-store-sync] [SECONDS=10]
//        tsx scripts/count-work.ts <scenario>...
// Counts, per arm, the dispatches, React commits and component renders over a
// window after load, with no CPU profile and no timing. A component counts as
// rendered when its fiber has the PerformedWork flag in a committed tree, read
// through a stand-in React DevTools hook installed before the app loads (the
// production react-dom reports every commit to it). This is a separate pass so
// the walk never runs during timed benchmark runs.
// Prints one JSON line per scenario/arm and a table.
import path from 'path'
import playwright from 'playwright'
import { runServer } from '../utils/server'

const scenarios = process.argv.slice(2)
const port = Number(process.env.BENCH_PORT || 9322)
const versions = (
  process.env.VERSIONS || '9.3.0,9.3.0-tuned,use-store,use-store-sync'
).split(',')
const seconds = Number(process.env.SECONDS || 10)

// A string, not a function: tsx would inject helpers (__name) into a
// serialized function that the page doesn't have.
const hookScript = `
(() => {
  const PerformedWork = 1
  // FunctionComponent, ClassComponent, ForwardRef, MemoComponent, SimpleMemoComponent
  const componentTags = new Set([0, 1, 11, 14, 15])
  const counts = { commits: 0, renders: 0, counting: false }
  window.__workCounts = counts
  // Flags bubble into subtreeFlags except below a bailed-out parent, whose
  // reused children keep stale flags, so prune on subtreeFlags.
  const walk = (fiber) => {
    for (let f = fiber; f !== null; f = f.sibling) {
      if (f.flags & PerformedWork && componentTags.has(f.tag)) counts.renders++
      if (f.child !== null && f.subtreeFlags & PerformedWork) walk(f.child)
    }
  }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject() { return 1 },
    checkDCE() {},
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) {
      if (!counts.counting) return
      counts.commits++
      walk(root.current.child)
    },
  }
})()
`

async function main() {
  const server = await runServer(
    port,
    path.resolve(process.env.BENCH_DIST || 'dist'),
  )
  const browser = await playwright.chromium.launch({
    channel: process.env.BENCH_CHROME_CHANNEL || undefined,
  })
  const rows: any[] = []
  for (const scenario of scenarios) {
    for (const v of versions) {
      const context = await browser.newContext()
      await context.addInitScript({ content: hookScript })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      await page.goto(`http://localhost:${port}/${v}/${scenario}/`)
      await page.evaluate(
        'window.__workCounts.counting = true; window.__benchWindow.start = performance.now()',
      )
      await page.waitForTimeout(seconds * 1000)
      const r: { dispatches: number; commits: number; renders: number } =
        await page.evaluate(`(() => {
          window.__workCounts.counting = false
          window.__benchWindow.end = performance.now()
          return {
            dispatches: window.getDispatchStats().count,
            commits: window.__workCounts.commits,
            renders: window.__workCounts.renders,
          }
        })()`)
      const row = {
        scenario,
        version: v,
        ...r,
        commitsPerDispatch: r.commits / r.dispatches,
        rendersPerDispatch: r.renders / r.dispatches,
        errors,
      }
      console.log(JSON.stringify(row))
      rows.push(row)
      await context.close()
    }
  }
  console.log(
    '\n| Scenario | Version | Dispatches | Commits/dispatch | Renders/dispatch |\n|---|---|---|---|---|',
  )
  for (const r of rows)
    console.log(
      `| ${r.scenario} | ${r.version} | ${r.dispatches} | ${r.commitsPerDispatch.toFixed(2)} | ${r.rendersPerDispatch.toFixed(1)} |${r.errors.length ? ' ERRORS' : ''}`,
    )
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
