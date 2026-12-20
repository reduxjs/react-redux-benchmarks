import React, { useLayoutEffect } from 'react'
import { configureStore } from '@reduxjs/toolkit'

import { renderApp } from '../../common'
import { dispatchTimingMiddleware } from '../../common/dispatch-timing'
import { rootReducer, selectSync, selectDeferred, DETAIL_IDS } from './state'

import App from './App'

// Store-driven selection that loads data through use() inside Suspense. One
// panel suspends in place and shows a fallback; the other follows the store
// through useDeferredValue and keeps the old detail until the data arrives.
// The interval is longer than React's 300 ms fallback throttle so updates
// do not overlap.
const store = configureStore({
  reducer: rootReducer,
  middleware: (gdm) =>
    gdm({
      immutabilityCheck: false,
      serializableCheck: false,
    }).concat(dispatchTimingMiddleware),
})

let n = 0
const select = () => {
  n++
  const id = Math.floor(Math.random() * DETAIL_IDS)
  store.dispatch(n % 2 === 0 ? selectSync(id) : selectDeferred(id))
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(select, 400)
  }, [])

  return <App />
}

// @ts-ignore
renderApp(RootApp, store)
