// Cost meter: per-update counts from the state-update cost model, with an
// estimated cost from fitted unit costs.
//
// Classic script with no dependencies. Load it before React (a <script> tag
// ahead of the bundle, or Playwright's addInitScript). It installs a React
// DevTools hook that classifies the fibers of each commit, a MutationObserver
// for DOM writes, and `window.__COST_METER__` with:
//   attachStore(store)  wrap a Redux-shaped store (dispatch, getState,
//                       subscribe) before it is passed to <Provider>
//   summary()           per-update-kind means and ratios
//   records()           the last `maxRecords` update records
//   report()            console.table of summary()
//   reset()             clear records and aggregates
//   configure(opts)     costs, locality, components, maxRecords, onRecord
//
// When the instrumented React build is loaded (costmodel/instrument), the
// meter passes store write and listener marks to `__CM__` and attaches the
// instrumentation record for the same group to each record as `cm`.
//
// One "update" groups every dispatch and commit that happen before the next
// macrotask: Redux dispatch, React-Redux notification, the sync-lane render in
// a microtask, and the MutationObserver delivery. Transitions that commit in a
// later task get their own record.
;(function (global) {
  if (global.__COST_METER__) return

  // Space-filling fit, Ryzen 7 5800H, Chromium, React 19.3 experimental, µs.
  // `render` is the per-changed-row cost of a light list row in the scan arm;
  // real components cost more, so the estimate is a floor for render work.
  var DEFAULT_COSTS = {
    check: 0.133,
    render: 5.26,
    bail: 0.125,
    host: 0.414,
    dom: 1.002,
  }

  var opts = {
    costs: Object.assign({}, DEFAULT_COSTS),
    // Multiplies the bail cost. 1 = fibers in tree order in memory (fresh
    // mount); about 1.8 after many scattered updates.
    locality: 1,
    components: true,
    maxRecords: 2000,
    onRecord: null,
  }
  if (global.__COST_METER_OPTIONS__) configure(global.__COST_METER_OPTIONS__)

  var COMPONENT = { 0: 1, 1: 1, 11: 1, 14: 1, 15: 1 }
  // HostComponent, HostText, HostHoistable, HostSingleton
  var HOST = { 5: 1, 6: 1, 26: 1, 27: 1 }
  var PERFORMED_WORK = 1
  var UPDATE = 4

  var COUNT_KEYS = [
    'dispatches',
    'listenerCalls',
    'checks',
    'renderReads',
    'commits',
    'visited',
    'rendered',
    'bailed',
    'mounted',
    'unmounted',
    'hooks',
    'hostVisited',
    'hostUpdates',
    'otherVisited',
    'domMutations',
    'reduceMs',
    'notifyMs',
    'commitsInNotify',
  ]

  var current = new Set()
  var group = null
  var listenerDepth = 0
  var commitCount = 0
  var strayMutations = 0
  var records = []
  var agg = new Map()

  function configure(o) {
    if (!o) return
    if (o.costs) Object.assign(opts.costs, o.costs)
    if (typeof o.locality === 'number') opts.locality = o.locality
    if (typeof o.components === 'boolean') opts.components = o.components
    if (typeof o.maxRecords === 'number') opts.maxRecords = o.maxRecords
    if ('onRecord' in o) opts.onRecord = o.onRecord
  }

  var channel = new MessageChannel()
  channel.port1.onmessage = closeGroup

  function openGroup() {
    if (group) return group
    group = {
      start: performance.now(),
      end: 0,
      meterMs: 0,
      tailMeterMs: 0,
      types: [],
      components: null,
    }
    for (var i = 0; i < COUNT_KEYS.length; i++) group[COUNT_KEYS[i]] = 0
    if (opts.components) group.components = new Map()
    channel.port2.postMessage(0)
    if (global.__CM__) global.__CM__.open()
    return group
  }

  function estimate(r) {
    var c = opts.costs
    var terms = {
      check: r.checks * c.check,
      render: r.rendered * c.render,
      bail: r.bailed * c.bail * opts.locality,
      host: r.hostVisited * c.host,
      dom: r.domMutations * c.dom,
    }
    var total = 0
    for (var k in terms) total += terms[k]
    terms.total = total
    return terms
  }

  function keyOf(g) {
    if (g.types.length === 0) return g.mountCommit ? '(mount)' : '(no dispatch)'
    var first = g.types[0]
    var same = true
    for (var i = 1; i < g.types.length; i++)
      if (g.types[i] !== first) same = false
    if (g.types.length === 1) return first
    return same
      ? first + ' ×' + g.types.length
      : first + ' +' + (g.types.length - 1)
  }

  var deferTimer = 0
  function deferredClose() {
    deferTimer = 0
    closeGroup()
  }

  function closeGroup() {
    var g = group
    if (!g) return
    // With the instrumentation runtime loaded, keep the group open while
    // React still has work from it: a render pass not yet committed, or
    // pending lanes (a deferred pass, a transition, a Suspense retry).
    var cm = global.__CM__
    if (cm && cm.busy() && performance.now() - g.start < cm.maxGroupMs) {
      if (!deferTimer) deferTimer = setTimeout(deferredClose, 1)
      return
    }
    if (observer) countMutations(observer.takeRecords())
    group = null
    var r = { key: keyOf(g), types: g.types }
    for (var i = 0; i < COUNT_KEYS.length; i++)
      r[COUNT_KEYS[i]] = g[COUNT_KEYS[i]]
    // The last commit's walk runs after g.end, so it is not in the span.
    r.spanMs = Math.max(
      0,
      (g.end || g.start) - g.start - (g.meterMs - g.tailMeterMs),
    )
    r.meterMs = g.meterMs
    r.estUs = estimate(r)
    if (g.components) {
      var top = []
      g.components.forEach(function (n, name) {
        top.push([name, n])
      })
      top.sort(function (a, b) {
        return b[1] - a[1]
      })
      r.renderedBy = top.slice(0, 8)
    }
    if (global.__CM__) r.cm = global.__CM__.close()
    records.push(r)
    if (records.length > opts.maxRecords)
      records.splice(0, records.length - opts.maxRecords)
    addToAggregate(r)
    if (opts.onRecord) opts.onRecord(r)
  }

  function addToAggregate(r) {
    var a = agg.get(r.key)
    if (!a) {
      a = {
        key: r.key,
        n: 0,
        sums: {},
        est: {},
        spanMs: 0,
        components: new Map(),
      }
      for (var i = 0; i < COUNT_KEYS.length; i++) a.sums[COUNT_KEYS[i]] = 0
      agg.set(r.key, a)
    }
    a.n++
    for (var j = 0; j < COUNT_KEYS.length; j++)
      a.sums[COUNT_KEYS[j]] += r[COUNT_KEYS[j]]
    for (var t in r.estUs) a.est[t] = (a.est[t] || 0) + r.estUs[t]
    a.spanMs += r.spanMs
    if (r.renderedBy)
      for (var k = 0; k < r.renderedBy.length; k++) {
        var e = r.renderedBy[k]
        a.components.set(e[0], (a.components.get(e[0]) || 0) + e[1])
      }
  }

  function summary() {
    var out = []
    agg.forEach(function (a) {
      var mean = {}
      for (var k in a.sums) mean[k] = a.sums[k] / a.n
      var est = {}
      for (var t in a.est) est[t] = a.est[t] / a.n
      var comps = []
      a.components.forEach(function (n, name) {
        comps.push([name, n / a.n])
      })
      comps.sort(function (x, y) {
        return y[1] - x[1]
      })
      out.push({
        key: a.key,
        updates: a.n,
        mean: mean,
        estUs: est,
        spanMs: a.spanMs / a.n,
        ratios: {
          // React-Redux checks every mounted subscriber; this is how many
          // checks each render that resulted from them cost.
          checksPerRender: mean.rendered ? mean.checks / mean.rendered : null,
          bailedPerRender: mean.rendered ? mean.bailed / mean.rendered : null,
          hostPerDom: mean.domMutations
            ? mean.hostVisited / mean.domMutations
            : null,
          reactShareOfEst: est.total ? (est.bail + est.host) / est.total : null,
          // Measured notify time per subscriber check, selector work included.
          usPerCheck: mean.checks ? (mean.notifyMs * 1000) / mean.checks : null,
          restMs: a.spanMs / a.n - mean.reduceMs - mean.notifyMs,
        },
        renderedBy: comps.slice(0, 8),
      })
    })
    out.sort(function (x, y) {
      return y.updates * y.estUs.total - x.updates * x.estUs.total
    })
    return {
      costs: opts.costs,
      locality: opts.locality,
      strayMutations: strayMutations,
      kinds: out,
    }
  }

  function report() {
    var s = summary()
    var rows = s.kinds.map(function (k) {
      return {
        update: k.key,
        n: k.updates,
        checks: +k.mean.checks.toFixed(1),
        rendered: +k.mean.rendered.toFixed(1),
        bailed: +k.mean.bailed.toFixed(1),
        hostVisited: +k.mean.hostVisited.toFixed(1),
        dom: +k.mean.domMutations.toFixed(1),
        estUs: +k.estUs.total.toFixed(1),
        spanMs: +k.spanMs.toFixed(3),
      }
    })
    if (console.table) console.table(rows)
    return s
  }

  function reset() {
    records = []
    agg = new Map()
    strayMutations = 0
  }

  function nameOf(f) {
    var t = f.type
    if (!t) return '?'
    if (f.tag === 14 || f.tag === 11) t = t.type || t.render || t
    return t.displayName || t.name || 'Anonymous'
  }

  function walk(rootFiber, g) {
    var stack = [rootFiber]
    while (stack.length) {
      var f = stack.pop()
      if (current.has(f)) continue
      if (f.alternate) current.delete(f.alternate)
      current.add(f)
      g.visited++
      if (COMPONENT[f.tag]) {
        if (f.alternate === null) g.mounted++
        if (f.flags & PERFORMED_WORK) {
          g.rendered++
          if (g.components) {
            var name = nameOf(f)
            g.components.set(name, (g.components.get(name) || 0) + 1)
          }
          if (f.tag !== 1)
            for (var h = f.memoizedState; h; h = h.next) g.hooks++
        } else g.bailed++
      } else if (HOST[f.tag]) {
        g.hostVisited++
        if (f.flags & UPDATE) g.hostUpdates++
      } else g.otherVisited++
      for (var c = f.child; c; c = c.sibling) stack.push(c)
    }
  }

  function onCommit(root) {
    var t0 = performance.now()
    var g = openGroup()
    if (commitCount === 0 && g.types.length === 0) g.mountCommit = true
    commitCount++
    g.commits++
    g.end = t0
    walk(root.current, g)
    var walkMs = performance.now() - t0
    g.meterMs += walkMs
    g.tailMeterMs = walkMs
    // A commit inside a store listener means notify time includes render and
    // commit work; keep the meter's own walk out of it.
    if (listenerDepth > 0) {
      g.commitsInNotify++
      g.notifyMs -= walkMs
    }
  }

  function onUnmount(fiber) {
    if (COMPONENT[fiber.tag] && group) group.unmounted++
    current.delete(fiber)
    if (fiber.alternate) current.delete(fiber.alternate)
  }

  var existing = global.__REACT_DEVTOOLS_GLOBAL_HOOK__
  if (existing) {
    var prevCommit = existing.onCommitFiberRoot
    var prevUnmount = existing.onCommitFiberUnmount
    existing.onCommitFiberRoot = function (id, root) {
      onCommit(root)
      if (prevCommit) return prevCommit.apply(this, arguments)
    }
    existing.onCommitFiberUnmount = function (id, fiber) {
      onUnmount(fiber)
      if (prevUnmount) return prevUnmount.apply(this, arguments)
    }
  } else {
    var nextId = 1
    global.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      supportsFiber: true,
      renderers: new Map(),
      inject: function (r) {
        var id = nextId++
        this.renderers.set(id, r)
        return id
      },
      checkDCE: function () {},
      onScheduleFiberRoot: function () {},
      onPostCommitFiberRoot: function () {},
      onCommitFiberRoot: function (_id, root) {
        onCommit(root)
      },
      onCommitFiberUnmount: function (_id, fiber) {
        onUnmount(fiber)
      },
    }
  }

  function countMutations(recs) {
    if (!recs.length) return
    if (group) group.domMutations += recs.length
    else strayMutations += recs.length
  }
  var observer = null
  if (typeof MutationObserver === 'function') {
    observer = new MutationObserver(countMutations)
    observer.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
    })
  }

  function attachStore(store) {
    if (store.__costMeterAttached) return store
    var dispatch = store.dispatch
    var getState = store.getState
    var subscribe = store.subscribe
    store.dispatch = function (action) {
      var g = openGroup()
      g.dispatches++
      g.types.push(
        action && typeof action === 'object'
          ? String(action.type)
          : typeof action === 'function'
            ? '(thunk)'
            : String(action),
      )
      g.pendingStart = performance.now()
      if (global.__CM__) global.__CM__.markWrite()
      try {
        return dispatch.apply(this, arguments)
      } finally {
        var t = performance.now()
        if (g.pendingStart) {
          g.reduceMs += t - g.pendingStart
          g.pendingStart = 0
          if (global.__CM__) global.__CM__.markWriteEnd()
        }
        if (group === g) {
          g.end = t
          g.tailMeterMs = 0
        }
      }
    }
    store.getState = function () {
      if (group) {
        if (listenerDepth > 0) group.checks++
        else group.renderReads++
      }
      return getState.apply(this, arguments)
    }
    store.subscribe = function (listener) {
      return subscribe.call(this, function () {
        // A batched notification can arrive with no dispatch on the stack.
        var g = listenerDepth === 0 ? openGroup() : group
        var t0 = 0
        if (g) {
          g.listenerCalls++
          if (listenerDepth === 0) {
            t0 = performance.now()
            if (g.pendingStart) {
              g.reduceMs += t0 - g.pendingStart
              g.pendingStart = 0
            }
          }
        }
        var cm = listenerDepth === 0 ? global.__CM__ : null
        if (cm) cm.markListenerStart()
        listenerDepth++
        try {
          return listener.apply(this, arguments)
        } finally {
          listenerDepth--
          if (t0) {
            var t1 = performance.now()
            g.notifyMs += t1 - t0
            g.end = t1
            g.tailMeterMs = 0
          }
          if (cm) cm.markListenerEnd()
        }
      })
    }
    store.__costMeterAttached = true
    return store
  }

  global.__COST_METER__ = {
    attachStore: attachStore,
    summary: summary,
    records: function () {
      return records.slice()
    },
    report: report,
    reset: reset,
    configure: configure,
    defaultCosts: DEFAULT_COSTS,
    // For costmodel/instrument/runtime.js, which opens a meter group when
    // React renders or commits before any dispatch or DevTools commit.
    _openGroup: openGroup,
  }
})(typeof window !== 'undefined' ? window : globalThis)
