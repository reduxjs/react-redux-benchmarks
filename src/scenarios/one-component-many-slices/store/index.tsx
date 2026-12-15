import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { incrementFirstSlice } from './state'
import App from './App'

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(incrementFirstSlice, 13)
  }, [])
  return <App />
}

renderApp(RootApp)
