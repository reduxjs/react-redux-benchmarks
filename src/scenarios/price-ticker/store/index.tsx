import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import App from './App'
import { tick } from './state'

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(tick, 13)
  }, [])
  return <App />
}

renderApp(RootApp)
