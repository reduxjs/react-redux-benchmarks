import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { allActions } from './state'
import App from './App'

const doRandomDispatch = () => {
  const randomIndex = Math.floor(Math.random() * allActions.length)
  allActions[randomIndex]()
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomDispatch, 25)
  }, [])
  return <App />
}

renderApp(RootApp)
