// use(store) port of deeptree-nested-hooks. The connect()ed class App
// becomes a function component with the same buttons and ids, and the
// driver clicks them at the same intervals. One store per counter and one
// per text field replace the per-component useSelector calls, so an update
// notifies only the components that read the changed value.
import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import App from './App'

function clickButton(id: string) {
  const element = document.getElementById(id)
  if (element) {
    element.click()
  }
}

const MULTIPLIER = 2

const DeepTreeNestedApp = () => {
  useLayoutEffect(() => {
    setInterval(() => clickButton('incrementRandom'), 13 * MULTIPLIER)
    setInterval(() => clickButton('appendRandomCharacter'), 37 * MULTIPLIER)
    setInterval(() => clickButton('incrementFifth'), 103 * MULTIPLIER)
    setInterval(() => clickButton('incrementThird'), 193 * MULTIPLIER)
    setInterval(() => clickButton('appendMany'), 251 * MULTIPLIER)
  }, [])

  return <App />
}

renderApp(DeepTreeNestedApp)
