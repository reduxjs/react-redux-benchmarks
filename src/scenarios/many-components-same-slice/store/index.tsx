import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { increment } from './state'
import App from './App'

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(increment, 13)
  }, [])
  return <App />
}

renderApp(RootApp)
