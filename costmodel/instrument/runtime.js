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
//   ms:     write, notify, gap (notify end to render start), render (summed
//           renderRoot time), commit (mutation + layout), passive
//   counts: counter deltas for the group (see sites.ts COUNTERS)
//   discarded: render counters from renders restarted before they committed
// }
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
  var records = []
  var maxRecords = 5000
  var group = null
  var renders = 0
  var commits = 0
  var freshStacks = 0

  var channel = new MessageChannel()
  channel.port1.onmessage = function () {
    if (group && group.own) finish()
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
    group = { own: own, t: t, renderMs: 0, commitMs: 0, passiveMs: 0 }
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
    var lastWrite = t.lastListener || t.writeDone
    var r = {
      t: t,
      ms: {
        write: t.writeDone && t.writeStart ? t.writeDone - t.writeStart : 0,
        notify:
          t.lastListener && t.writeDone ? t.lastListener - t.writeDone : 0,
        gap: t.renderStart && lastWrite ? t.renderStart - lastWrite : 0,
        render: g.renderMs,
        commit: g.commitMs,
        passive: g.passiveMs,
      },
      counts: counts,
      discarded: disc,
    }
    records.push(r)
    if (records.length > maxRecords)
      records.splice(0, records.length - maxRecords)
    return r
  }

  function setOnce(key, value) {
    var g = ensure()
    if (!g.t[key]) g.t[key] = value
  }

  global.__CM__ = {
    attach: attach,
    // Meter hooks.
    open: open,
    close: finish,
    markWrite: function () {
      setOnce('writeStart', now())
    },
    markListenerStart: function () {
      setOnce('writeDone', now())
    },
    markListenerEnd: function () {
      ensure().t.lastListener = now()
    },
    // React hooks (inserted by plugin.ts).
    renderEnter: function () {
      if (renderDepth++ > 0) return
      var g = ensure()
      renderT0 = now()
      if (!g.t.renderStart) g.t.renderStart = renderT0
      c[renders]++
    },
    renderExit: function () {
      if (--renderDepth > 0 || !group) return
      var t = now()
      group.renderMs += t - renderT0
      group.t.renderEnd = t
    },
    freshStack: function () {
      c[freshStacks]++
      var rc = meta.renderCounters
      if (renderOpen)
        for (var i = 0; i < rc.length; i++)
          discarded[rc[i]] += c[rc[i]] - mark[rc[i]]
      for (var j = 0; j < rc.length; j++) mark[rc[j]] = c[rc[j]]
      renderOpen = true
    },
    commitEnter: function () {
      ensure()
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
