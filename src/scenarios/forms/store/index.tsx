// use(store) port of forms: one store per textarea. The driver types into a
// random textarea with user-event, exactly as the Redux version does.
//
// The textarea is controlled, so updateInput wraps store.update in flushSync
// (see state.ts).
import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { typeTextInRandomInput } from '../inputs'
import App from './App'

async function infiniteBobRoss() {
  while (true) {
    await typeTextInRandomInput()
  }
}

const FormsApp = () => {
  useLayoutEffect(() => {
    setTimeout(infiniteBobRoss, 50)
  }, [])
  return <App />
}

renderApp(FormsApp)
