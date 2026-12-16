// use(store) port of entity-list-array. The Redux version stores a plain
// array and every row runs an O(n) find in its selector on every dispatch;
// the analog here is an array of per-item stores, so a value change notifies
// one row and only add/remove/setAll re-render the list.
import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { CATEGORIES } from '../constants'
import { getNextId } from '../state'
import { addOne, getItems, removeOne, setAll, updateMany, updateOne } from './state'
import { ItemList } from './components'

const randomCategory = () =>
  CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)]

const dispatchRandom = () => {
  const roll = Math.random()
  const state = getItems()

  if (state.length === 0) return

  const randomIndex = Math.floor(Math.random() * state.length)
  const randomId = state[randomIndex].id

  if (roll < 0.55) {
    updateOne({
      id: randomId,
      changes: { value: Math.floor(Math.random() * 1000), updatedAt: Date.now() },
    })
  } else if (roll < 0.7) {
    const id = getNextId()
    addOne({
      id,
      value: Math.floor(Math.random() * 1000),
      label: `Item ${id}`,
      category: randomCategory(),
      updatedAt: Date.now(),
    })
  } else if (roll < 0.8) {
    removeOne(randomId)
  } else if (roll < 0.95) {
    const updates = Array.from({ length: Math.min(10, state.length) }).map(() => {
      const idx = Math.floor(Math.random() * state.length)
      return {
        id: state[idx].id,
        changes: { value: Math.floor(Math.random() * 1000), updatedAt: Date.now() },
      }
    })
    updateMany(updates)
  } else {
    const items = Array.from({ length: 100 }).map((_, i) => ({
      id: i,
      value: Math.floor(Math.random() * 1000),
      label: `Item ${i}`,
      category: randomCategory(),
      updatedAt: Date.now(),
    }))
    setAll(items)
  }
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(dispatchRandom, 25)
  }, [])
  return <ItemList />
}

renderApp(RootApp)
