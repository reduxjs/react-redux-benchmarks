// The use(store) counterpart of src/common/index.tsx. Same Profiler wiring
// and the same window globals the runner reads; no Provider, because stores
// are module values read with use(store).
import React, { Profiler, ProfilerProps } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { getDispatchStats, recordDispatch } from './dispatch-timing'

document.title = `React-Redux Benchmarks: ${process.env.NAME!} / ${
  process.env.RR_VERSION
}`

// @ts-ignore
const renderResults: any[] = []
// @ts-ignore
window.renderResults = renderResults

const commitListeners = new Set<() => void>()

const onAppRendered: ProfilerProps['onRender'] = (
  id,
  phase,
  actualTime,
  baseTime,
  startTime,
  commitTime,
) => {
  renderResults.push({ id, phase, actualTime, baseTime, startTime, commitTime })
  for (const l of [...commitListeners]) l()
}

// Resolves on the next Profiler commit. Store updates are transitions, so
// unlike a react-redux dispatch the render is not done by the next macrotask;
// interaction timing waits on this instead.
export function nextCommit(timeoutMs = 2000): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (committed: boolean) => {
      commitListeners.delete(listener)
      clearTimeout(timer)
      resolve(committed)
    }
    const listener = () => done(true)
    const timer = setTimeout(() => done(false), timeoutMs)
    commitListeners.add(listener)
  })
}

export const renderApp = (App: React.ComponentType) => {
  const root = createRoot(document.getElementById('root')!)
  root.render(
    <Profiler id="appProfiler" onRender={onAppRendered}>
      <App />
    </Profiler>,
  )
}

// Times store.update the way dispatchTimingMiddleware times dispatch(), so
// the "Dispatches" column stays comparable. Nested calls (an update inside a
// timed update) count once, like nested thunk dispatches.
//
// In the use-store-sync build (STORE_SYNC=1) every timed update runs inside
// flushSync: the updates get SyncLane and render before timed() returns, in
// the same task, instead of as a transition. (react-redux renders its SyncLane
// update in a microtask right after dispatch returns, so its render is in the
// same task but outside its timer.)
const sync = process.env.STORE_SYNC === '1'
let depth = 0
export function timed<T>(action: string, fn: () => T): T {
  if (depth > 0) return fn()
  const start = performance.now()
  depth++
  try {
    return sync ? flushSync(fn) : fn()
  } finally {
    depth--
    recordDispatch(action, start, performance.now() - start)
  }
}

export { getDispatchStats }

import { setCommitWaiter } from './interaction-timing'
setCommitWaiter(() => nextCommit())
