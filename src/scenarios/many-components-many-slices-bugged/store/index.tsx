import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { NUMBER_OF_COMPONENTS } from '../constants'
import { increment } from './state'
import App from './App'

// The Redux "bug" is a selector that returns a new object on every call, so
// every one of the 5000 components re-renders on every dispatch even though
// only one counter changed. With use(store) there is no selector to get wrong;
// the equivalent mistake is subscribing at the wrong granularity: all counters
// live in one store and each component reads its counter out of it, so every
// update re-renders all 5000 readers. (The correct version is
// ../../many-components-many-slices/store, one store per counter.)

const incrementRandom = () => {
  increment(Math.floor(Math.random() * NUMBER_OF_COMPONENTS))
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(incrementRandom, 13)
  }, [])
  return <App />
}

renderApp(RootApp)
