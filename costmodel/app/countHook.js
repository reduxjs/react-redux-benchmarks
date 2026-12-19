// Classic script inlined into index.html ahead of the app bundle. It only does
// anything on `?count=1` pages: a fake React DevTools hook that classifies the
// fibers each commit touched, a MutationObserver for DOM writes, and the
// react-redux signals operation counters. Timing pages never install it.
;(function () {
  var q = new URLSearchParams(location.search)
  if (q.get('count') !== '1') return
  window.__REACT_REDUX_SIGNALS_COUNTERS__ = {}
  var fc = (window.__fiberCounts = {
    commits: 0,
    visited: 0,
    rendered: 0,
    bailed: 0,
    hostVisited: 0,
    hostUpdates: 0,
    hooks: 0,
    otherVisited: 0,
  })
  // Fibers in the last committed tree. A fiber React worked on in a render is
  // the alternate object of the one it replaces, so "not in the previous tree"
  // means visited. An unvisited fiber's subtree was not cloned, so the walk
  // stops there and costs O(visited).
  var current = new Set()
  var COMPONENT = { 0: 1, 1: 1, 11: 1, 14: 1, 15: 1 }
  var HOST = { 5: 1, 6: 1 }
  function walk(rootFiber) {
    var stack = [rootFiber]
    while (stack.length) {
      var f = stack.pop()
      if (current.has(f)) continue
      if (f.alternate) current.delete(f.alternate)
      current.add(f)
      fc.visited++
      if (COMPONENT[f.tag]) {
        if (f.flags & 1) {
          fc.rendered++
          var h = f.memoizedState
          if (f.tag !== 1) {
            while (h) {
              fc.hooks++
              h = h.next
            }
          }
        } else fc.bailed++
      } else if (HOST[f.tag]) {
        fc.hostVisited++
        if (f.flags & 4) fc.hostUpdates++
      } else fc.otherVisited++
      for (var c = f.child; c; c = c.sibling) stack.push(c)
    }
  }
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers: new Map(),
    inject: function (r) {
      this.renderers.set(1, r)
      return 1
    },
    checkDCE: function () {},
    onScheduleFiberRoot: function () {},
    onCommitFiberUnmount: function () {},
    onPostCommitFiberRoot: function () {},
    onCommitFiberRoot: function (_id, root) {
      fc.commits++
      walk(root.current)
    },
  }
})()
