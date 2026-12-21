import React, { useLayoutEffect } from 'react'
import { configureStore } from '@reduxjs/toolkit'

import { renderApp } from '../../common'
import { dispatchTimingMiddleware } from '../../common/dispatch-timing'
import {
  rootReducer,
  setFilter,
  setFilterDirect,
  tick,
  bumpPrice,
  FILTERS,
  ITEM_COUNT,
} from './state'

import App from './App'

// A filter typed into a store-backed input while a ticker keeps writing to
// the store. The list follows the filter through useDeferredValue, so its
// re-render is a concurrent pass that the ticker's sync renders interrupt.
// setFilterDirect renders the same list change synchronously for comparison.
const store = configureStore({
  reducer: rootReducer,
  middleware: (gdm) =>
    gdm({
      immutabilityCheck: false,
      serializableCheck: false,
    }).concat(dispatchTimingMiddleware),
})

let filterIndex = 0
const changeFilter = () => {
  filterIndex = (filterIndex + 1) % FILTERS.length
  const action = filterIndex % 2 === 0 ? setFilter : setFilterDirect
  store.dispatch(action(FILTERS[filterIndex]))
}

const doTick = () => {
  if (Math.random() < 0.5) store.dispatch(tick())
  else store.dispatch(bumpPrice(Math.floor(Math.random() * ITEM_COUNT)))
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(changeFilter, 150)
    setInterval(doTick, 11)
  }, [])

  return <App />
}

// @ts-ignore
renderApp(RootApp, store)
