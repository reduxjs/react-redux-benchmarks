// use(store) port of entity-list: an id-list store plus one store per entity,
// in place of an entity adapter read by a per-row selector. Same driver and
// action mix as the Redux version.
import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { CATEGORIES } from '../constants'
import { getNextId } from '../state'
import { addOne, getIds, removeOne, setAll, updateMany, updateOne } from './state'
import { ItemList } from './components'

const randomCategory = () =>
  CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)]

const dispatchRandom = () => {
  const roll = Math.random()
  const ids = getIds()

  if (ids.length === 0) return

  const randomId = ids[Math.floor(Math.random() * ids.length)]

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
    const updates = Array.from({ length: Math.min(10, ids.length) }).map(() => ({
      id: ids[Math.floor(Math.random() * ids.length)],
      changes: { value: Math.floor(Math.random() * 1000), updatedAt: Date.now() },
    }))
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
