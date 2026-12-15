import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import {
  incrementLoginCount,
  touch,
  incrementUnread,
  updateRandomItem,
  updateScrollPosition,
} from './state'
import { NUM_DATA_ITEMS } from '../constants'
import App from './App'

function doRandomDispatch() {
  const roll = Math.random() * 100
  if (roll < 20) {
    incrementLoginCount() // no reader
  } else if (roll < 40) {
    touch() // no reader
  } else if (roll < 60) {
    incrementUnread() // all 1000 cards
  } else if (roll < 80) {
    updateRandomItem(Math.floor(Math.random() * NUM_DATA_ITEMS)) // one card
  } else {
    updateScrollPosition() // no reader
  }
}

const MultiSelectorApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomDispatch, 25)
  }, [])
  return <App />
}

renderApp(MultiSelectorApp)
