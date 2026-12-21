// Cost-model instrumentation runtime: the page side of costmodel/instrument.
//
// Classic script with no dependencies. Load it before an instrumented React
// build (plugin.ts throws at React load time otherwise). It defines
// `globalThis.__CM__`, which the inserted React code and the cost meter
// (costmodel/meter/meter.js) call. API for pages and runners:
//   __CM__.records()   update records, oldest first
//   __CM__.reset()     clear records
//   __CM__.info()      build, mode, sites, crossOriginIsolated
//
// One record per update group. With the meter loaded, groups are the
// meter's (open on dispatch or commit, close on the next macrotask) and the
// meter attaches each record to its own as `cm`. Without the meter, the
// runtime opens a group on the first render or commit and closes it the same
// way.
//
// Record: {
//   t:      absolute performance.now() marks: writeStart (first dispatch),
//           writeDone (first store listener starts), lastListener (last
//           top-level listener returns), renderStart, renderEnd, commitStart
//           (mutation phase starts), commitDone (layout effects done, before
//           the DevTools hook), passiveDone
//   ms:     write (summed, dispatch to first listener), notify (summed time
//           in top-level listeners), gap (last listener end to the group's
//           first render start), render (summed renderRoot time), commit
//           (mutation + layout), passive
//   counts: counter deltas for the group (see sites.ts COUNTERS)
//   discarded: render counters from renders restarted before they committed
//   passes: render passes that ran in the group, oldest first:
//           { lane, lanes, slices, ms, outcome, by, sync } where lane is
//           the highest priority lane class, slices counts renderRoot calls
//           (a concurrent render yields between slices), outcome is
//           'committed', 'restarted' (prepareFreshStack threw it away) or
//           'open' (not finished when the group closed), by is the lane
//           class of the pass that replaced a restarted one ('same' when it
//           rendered the same lanes again: a ping, or the external store
//           consistency check re-rendering synchronously), and sync is true
//           when any slice ran in renderRootSync
// }
//
// __CM__.busy() is true while a render pass has started and not committed
// or restarted (for at most MAX_PASS_MS), or while the root has pending
// lanes other than idle and offscreen: a deferred value's second pass, a
// transition, or a Suspense retry waiting for data. The meter keeps its
// group open while busy (for at most MAX_GROUP_MS), so that work stays in
// the record of the update that started it.
;(function (global) {
  if (global.__CM__) return

  var now = performance.now.bind(performance)
  var T_KEYS = [
    'writeStart',
    'writeDone',
    'lastListener',
    'renderStart',
    'renderEnd',
    'commitStart',
    'commitDone',
    'passiveDone',
  ]
  var meta = null
  var c = null
  var base = null
  var discarded = null
  var discardBase = null
  var mark = null
  var renderOpen = false
  var renderT0 = 0
  var renderDepth = 0
  var renderKind = 0
  var records = []
  var maxRecords = 5000
  var group = null
  var renders = 0
  var commits = 0
  var freshStacks = 0
  var pass = null
  var root = null
  var MAX_PASS_MS = 1000
  var MAX_GROUP_MS = 1000
  // Lanes below IdleHydrationLane: everything React will get to on its own.
  var ACTIVE_LANES = 134217727

  function busy() {
    if (pass && !pass.outcome && now() - pass.start < MAX_PASS_MS) return true
    return !!root && (root.pendingLanes & ACTIVE_LANES) !== 0
  }

  var channel = new MessageChannel()
  channel.port1.onmessage = closeOwn
  function closeOwn() {
    if (!group || !group.own) return
    if (busy() && now() - group.start < MAX_GROUP_MS) setTimeout(closeOwn, 1)
    else finish()
  }

  function attach(m) {
    if (meta)
      throw new Error('[costmodel] two instrumented React builds loaded')
    meta = m
    var n = m.counters.length
    c = new Int32Array(n)
    base = new Int32Array(n)
    discarded = new Int32Array(n)
    discardBase = new Int32Array(n)
    mark = new Int32Array(n)
    renders = m.counters.indexOf('renders')
    commits = m.counters.indexOf('commits')
    freshStacks = m.counters.indexOf('freshStacks')
    return c
  }

  function newGroup(own) {
    var t = {}
    for (var i = 0; i < T_KEYS.length; i++) t[T_KEYS[i]] = 0
    group = {
      own: own,
      start: now(),
      t: t,
      writeT0: 0,
      listenerT0: 0,
      writeMs: 0,
      notifyMs: 0,
      gapMs: 0,
      renderMs: 0,
      commitMs: 0,
      passiveMs: 0,
      discardedMs: 0,
      passes: [],
    }
    if (pass && !pass.outcome) group.passes.push(pass)
    if (c) {
      base.set(c)
      discardBase.set(discarded)
    }
    return group
  }

  // Called by the meter's openGroup.
  function open() {
    if (group) finish()
    newGroup(false)
  }

  // Passive effects flushed in a later task do not open a meter group, so
  // the meter's records keep the same keys with and without instrumentation.
  function ensure(ownOnly) {
    if (group) return group
    var meter = global.__COST_METER__
    if (!ownOnly && meter && meter._openGroup) {
      meter._openGroup()
      if (group) return group
    }
    newGroup(true)
    channel.port2.postMessage(0)
    return group
  }

  function finish() {
    var g = group
    if (!g) return null
    group = null
    var t = g.t
    var counts = {}
    var disc = {}
    if (c) {
      for (var i = 0; i < meta.counters.length; i++)
        counts[meta.counters[i]] = c[i] - base[i]
      for (var j = 0; j < meta.renderCounters.length; j++) {
        var k = meta.renderCounters[j]
        disc[meta.counters[k]] = discarded[k] - discardBase[k]
      }
    }
    var r = {
      t: t,
      ms: {
        write: g.writeMs,
        notify: g.notifyMs,
        gap: g.gapMs,
        render: g.renderMs,
        commit: g.commitMs,
        passive: g.passiveMs,
        discarded: g.discardedMs,
      },
      counts: counts,
      discarded: disc,
      passes: g.passes.map(function (p) {
        return {
          lane: p.lane,
          lanes: p.lanes,
          slices: p.slices,
          ms: p.ms,
          outcome: p.outcome || 'open',
          by: p.by,
          sync: p.sync,
        }
      }),
    }
    records.push(r)
    if (records.length > maxRecords)
      records.splice(0, records.length - maxRecords)
    return r
  }

  // Class of the highest priority lane, from ReactFiberLane's bit layout.
  function laneName(lanes) {
    var l = lanes & -lanes
    if (l & 3) return 'sync'
    if (l & 12) return 'input'
    if (l & 48) return 'default'
    if (l & 4194240) return 'transition'
    if (l & 62914560) return 'retry'
    if (l & 805306368) return 'idle'
    if (l & 1073741824) return 'offscreen'
    return 'other'
  }

  function startPass(lanes) {
    pass = {
      lane: laneName(lanes),
      lanes: lanes,
      start: now(),
      slices: 0,
      ms: 0,
      outcome: null,
      by: null,
      sync: false,
    }
    ensure().passes.push(pass)
  }

  function endPass(outcome) {
    if (!pass || pass.outcome) return
    pass.outcome = outcome
    if (outcome === 'restarted' && group) group.discardedMs += pass.ms
  }

  function endWrite(g, t) {
    if (g.writeT0) g.writeMs += t - g.writeT0
    g.writeT0 = 0
  }

  global.__CM__ = {
    attach: attach,
    // Meter hooks.
    open: open,
    close: finish,
    markWrite: function () {
      var g = ensure()
      g.writeT0 = now()
      if (!g.t.writeStart) g.t.writeStart = g.writeT0
    },
    // A dispatch returned without notifying any listener.
    markWriteEnd: function () {
      endWrite(ensure(), now())
    },
    markListenerStart: function () {
      var g = ensure()
      var t = now()
      endWrite(g, t)
      g.listenerT0 = t
      if (!g.t.writeDone) g.t.writeDone = t
    },
    markListenerEnd: function () {
      var g = ensure()
      var t = now()
      if (g.listenerT0) g.notifyMs += t - g.listenerT0
      g.listenerT0 = 0
      g.t.lastListener = t
    },
    // React hooks (inserted by plugin.ts).
    renderEnter: function (concurrent, _lanes) {
      if (renderDepth++ > 0) return
      renderKind = concurrent
      var g = ensure()
      renderT0 = now()
      if (!g.t.renderStart) {
        g.t.renderStart = renderT0
        if (g.t.lastListener) g.gapMs = renderT0 - g.t.lastListener
      }
      c[renders]++
    },
    renderExit: function () {
      if (--renderDepth > 0 || !group) return
      var t = now()
      group.renderMs += t - renderT0
      group.t.renderEnd = t
      if (pass && !pass.outcome) {
        pass.slices++
        pass.ms += t - renderT0
        if (!renderKind) pass.sync = true
        if (group.passes.indexOf(pass) < 0) group.passes.push(pass)
      }
    },
    freshStack: function (lanes, r) {
      root = r
      c[freshStacks]++
      if (pass && !pass.outcome)
        pass.by = lanes === pass.lanes ? 'same' : laneName(lanes)
      endPass('restarted')
      startPass(lanes)
      var rc = meta.renderCounters
      if (renderOpen)
        for (var i = 0; i < rc.length; i++)
          discarded[rc[i]] += c[rc[i]] - mark[rc[i]]
      for (var j = 0; j < rc.length; j++) mark[rc[j]] = c[rc[j]]
      renderOpen = true
    },
    commitEnter: function (_lanes, r) {
      root = r
      ensure()
      endPass('committed')
      renderOpen = false
      c[commits]++
    },
    commitStart: function () {
      var g = ensure()
      g.commitT0 = now()
      if (!g.t.commitStart) g.t.commitStart = g.commitT0
    },
    commitDone: function () {
      var g = ensure()
      var t = now()
      if (g.commitT0) g.commitMs += t - g.commitT0
      g.commitT0 = 0
      g.t.commitDone = t
    },
    passiveDone: function (t0) {
      var g = ensure(true)
      var t = now()
      g.passiveMs += t - t0
      g.t.passiveDone = t
    },
    busy: busy,
    maxGroupMs: MAX_GROUP_MS,
    records: function () {
      return records.slice()
    },
    reset: function () {
      records = []
    },
    info: function () {
      return {
        build: meta && meta.build,
        mode: meta && meta.mode,
        sites: meta && meta.sites,
        counters: meta && meta.counters,
        crossOriginIsolated: !!global.crossOriginIsolated,
      }
    },
  }
})(typeof window !== 'undefined' ? window : globalThis)
