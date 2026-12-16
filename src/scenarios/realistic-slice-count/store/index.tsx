import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { incrementActions, toggleActions } from './state'
import App from './App'

let tick = 0

const dispatchNext = () => {
  const sliceIndex = tick % incrementActions.length
  if (tick % 8 === 7) {
    toggleActions[sliceIndex]()
  } else {
    incrementActions[sliceIndex]()
  }
  tick++
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(dispatchNext, 13)
  }, [])
  return <App />
}

renderApp(RootApp)
