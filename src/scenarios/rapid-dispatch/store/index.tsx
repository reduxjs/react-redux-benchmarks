import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { NUM_ITEMS } from '../constants'
import { setStatus, updateValue, touch, incrementA } from './state'
import App from './App'

// Same driver as ../dispatchers.ts: one timed() per Redux dispatch. Several
// updates in one tick may be batched into one transition render; that is
// the store API's behavior and is left in.
const randomItemId = () => Math.floor(Math.random() * NUM_ITEMS)

function syncBurst() {
  const id = randomItemId()
  setStatus(id, 'pending')
  updateValue(id, Math.floor(Math.random() * 1000))
  setStatus(id, 'done')
  touch()
  incrementA()
}

function thunkBurst() {
  const id = randomItemId()
  setStatus(id, 'pending')
  setTimeout(() => {
    updateValue(id, Math.floor(Math.random() * 1000))
    setStatus(id, 'done')
  }, 0)
}

function doRandomDispatch() {
  const roll = Math.random()
  if (roll < 0.4) syncBurst()
  else if (roll < 0.7) thunkBurst()
  else incrementA()
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomDispatch, 100)
  }, [])
  return <App />
}

renderApp(RootApp)
