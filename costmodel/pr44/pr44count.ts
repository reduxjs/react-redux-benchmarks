// Usage, from a checkout with a PR #44 build in dist/ (cwd or BENCH_ROOT):
//   VERSIONS=a,b SECONDS=8 OUT=counts.jsonl [BENCH_DIST=dist] bun costmodel/pr44/pr44count.ts <scenario>...
// Deterministic-ish work counts per dispatch for the PR #44 scenarios, no timing.
// Fiber walk as in the cost-model countHook; react-redux subscriber checks are
// calls to each useSyncExternalStore hook's getSnapshot (wrapped on every commit)
// made while the Provider subscription is notifying; use(store)
// updates and notified readers come from wrapping each store's bound update.
import path from 'path'
import { pathToFileURL } from 'url'

const benchRoot = path.resolve(process.env.BENCH_ROOT || process.cwd())
const fromRoot = (p: string) => pathToFileURL(path.join(benchRoot, p)).href
const { default: playwright } = await import(
  fromRoot('node_modules/playwright/index.js')
)
const { runServer } = await import(fromRoot('utils/server.ts'))

const scenarios = process.argv.slice(2)
const port = Number(process.env.BENCH_PORT || 9341)
const versions = (process.env.VERSIONS || '9.3.0,9.3.0-tuned,use-store').split(
  ',',
)
const seconds = Number(process.env.SECONDS || 8)
const out = process.env.OUT

const hookScript = `
(() => {
  const c = window.__pc = { counting: false, commits: 0, visited: 0, rendered: 0, bailed: 0,
    hostVisited: 0, hostUpdates: 0, hooks: 0, otherVisited: 0, dom: 0,
    checks: 0, snapOther: 0, notifies: 0, storeUpdates: 0, notified: 0 }
  const stores = window.__pcStores = []
  const STORE = Symbol.for('react.store')
  const origBind = Function.prototype.bind
  Function.prototype.bind = function (thisArg, ...rest) {
    const b = origBind.call(this, thisArg, ...rest)
    if (thisArg && typeof thisArg === 'object' && thisArg.$$typeof === STORE && rest.length === 0) {
      stores.push(thisArg)
      return function (action) {
        if (c.counting) { c.storeUpdates++; const r = thisArg._readers; c.notified += r ? r.size : 0 }
        return b(action)
      }
    }
    return b
  }
  let inNotify = false
  const wrapped = new WeakSet()
  const instrumentQueue = (q) => {
    if (wrapped.has(q)) return
    wrapped.add(q)
    let raw = q.getSnapshot
    const w = function () {
      if (c.counting) { if (inNotify) c.checks++; else c.snapOther++ }
      return raw.apply(this, arguments)
    }
    Object.defineProperty(q, 'getSnapshot', { configurable: true, enumerable: true,
      get() { return w }, set(v) { raw = v === w ? raw : v } })
  }
  const instrumentFiber = (f) => {
    if (f.tag === 1 || !COMPONENT[f.tag]) return
    for (let h = f.memoizedState; h; h = h.next)
      if (h.queue && typeof h.queue.getSnapshot === 'function') instrumentQueue(h.queue)
  }
  const current = new Set()
  const COMPONENT = { 0: 1, 1: 1, 11: 1, 14: 1, 15: 1 }
  const HOST = { 5: 1, 6: 1 }
  function walk(rootFiber) {
    const stack = [rootFiber]
    while (stack.length) {
      const f = stack.pop()
      if (current.has(f)) continue
      if (f.alternate) current.delete(f.alternate)
      current.add(f)
      instrumentFiber(f)
      if (!c.counting) { for (let ch = f.child; ch; ch = ch.sibling) stack.push(ch); continue }
      c.visited++
      if (COMPONENT[f.tag]) {
        if (f.flags & 1) {
          c.rendered++
          if (f.tag !== 1) for (let h = f.memoizedState; h; h = h.next) c.hooks++
        } else c.bailed++
      } else if (HOST[f.tag]) {
        c.hostVisited++
        if (f.flags & 4) c.hostUpdates++
      } else c.otherVisited++
      for (let ch = f.child; ch; ch = ch.sibling) stack.push(ch)
    }
  }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, renderers: new Map(),
    inject() { return 1 }, checkDCE() {}, onScheduleFiberRoot() {},
    onCommitFiberUnmount() {}, onPostCommitFiberRoot() {},
    onCommitFiberRoot(_id, root) { window.__pcRoot = root; if (c.counting) c.commits++; walk(root.current) },
  }
  // Static census of the committed tree, and react-redux instrumentation.
  window.__pcCensus = () => {
    let comps = 0, hosts = 0, uses = 0, fibers = 0
    const stack = [window.__pcRoot.current]
    while (stack.length) {
      const f = stack.pop(); fibers++
      if (COMPONENT[f.tag]) { comps++; if (f.tag !== 1) for (let h = f.memoizedState; h; h = h.next) if (h.queue && typeof h.queue.getSnapshot === 'function') uses++ }
      else if (HOST[f.tag]) hosts++
      for (let ch = f.child; ch; ch = ch.sibling) stack.push(ch)
    }
    let readers = 0, liveStores = 0
    for (const s of stores) if (s._readers && s._readers.size) { liveStores++; readers += s._readers.size }
    return { fibers, comps, hosts, uSESHooks: uses, liveStores, readers }
  }
  window.__pcInstrumentRedux = () => {
    const stack = [window.__pcRoot.current]
    while (stack.length) {
      const f = stack.pop()
      const v = f.memoizedProps && f.memoizedProps.value
      if (v && v.store && v.subscription && typeof v.store.getState === 'function') {
        const sub = v.subscription, store = v.store
        const osc = sub.onStateChange
        if (typeof osc !== 'function') return 'no onStateChange'
        sub.onStateChange = function () { inNotify = true; if (c.counting) c.notifies++; try { return osc.apply(this, arguments) } finally { inNotify = false } }
        return 'ok'
      }
      for (let ch = f.child; ch; ch = ch.sibling) stack.push(ch)
    }
    return 'no provider'
  }
  document.addEventListener('DOMContentLoaded', () => {
    const el = document.getElementById('root')
    if (!el) return
    new MutationObserver((recs) => { if (c.counting) c.dom += recs.length })
      .observe(el, { subtree: true, childList: true, characterData: true, attributes: true })
  })
})()
`

async function main() {
  const server = await runServer(
    port,
    path.resolve(benchRoot, process.env.BENCH_DIST || 'dist'),
  )
  const browser = await playwright.chromium.launch({
    channel: process.env.BENCH_CHROME_CHANNEL || undefined,
  })
  const rows: Record<string, unknown>[] = []
  for (const scenario of scenarios) {
    for (const v of versions) {
      const context = await browser.newContext()
      await context.addInitScript({ content: hookScript })
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(String(e)))
      const resp = await page.goto(`http://localhost:${port}/${v}/${scenario}/`)
      if (!resp || !resp.ok()) {
        await context.close()
        continue
      }
      await page.waitForTimeout(1500)
      const r = (await page.evaluate(`(async () => {
        const redux = window.__pcInstrumentRedux ? window.__pcInstrumentRedux() : 'none'
        const census0 = window.__pcCensus()
        await new Promise((res) => setTimeout(res, 50))
        window.__pc.counting = true
        window.__benchWindow.start = performance.now()
        await new Promise((res) => setTimeout(res, ${seconds * 1000}))
        window.__pc.counting = false
        window.__benchWindow.end = performance.now()
        await new Promise((res) => setTimeout(res, 0))
        const { counting, ...counts } = window.__pc
        return { redux, census0, census1: window.__pcCensus(), dispatches: window.getDispatchStats().count, counts }
      })()`)) as {
        dispatches: number
        counts: Record<string, number>
      } & Record<string, unknown>
      const per: Record<string, number> = {}
      for (const [k, x] of Object.entries(r.counts))
        per[k] = r.dispatches ? x / r.dispatches : NaN
      const row = { scenario, version: v, ...r, perDispatch: per, errors }
      console.log(JSON.stringify(row))
      rows.push(row)
      await context.close()
    }
  }
  if (out)
    await Bun.write(out, rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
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
