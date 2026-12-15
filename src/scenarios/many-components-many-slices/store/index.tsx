import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { NUMBER_OF_COMPONENTS } from '../constants'
import { increment } from './state'
import App from './App'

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
