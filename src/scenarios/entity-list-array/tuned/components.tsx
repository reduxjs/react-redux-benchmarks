import React from 'react'
import { shallowEqual, useSelector } from 'react-redux'
import { createSelector } from '@reduxjs/toolkit'
import { selectIds, selectAll } from '../state'
import type { RootState, Item } from '../state'

// One memoized id -> item index per state array (rebuilt only when the array
// changes). Keeps the first match so it agrees with Array.prototype.find.
const selectEntitiesById = createSelector([selectAll], (items) => {
  const map = new Map<number, Item>()
  for (let i = 0; i < items.length; i++) {
    const item = items[i]
    if (!map.has(item.id)) map.set(item.id, item)
  }
  return map
})

const selectById = (state: RootState, id: number) =>
  selectEntitiesById(state).get(id)

const ItemRow = React.memo(function ItemRow({ id }: { id: number }) {
  const item = useSelector((state: RootState) => selectById(state, id))
  if (!item) return null
  return (
    <div>
      {item.label}: {item.value}
    </div>
  )
})

export function ItemList() {
  const ids = useSelector(selectIds, shallowEqual)
  return (
    <div>
      {ids.map((id) => (
        <ItemRow key={id} id={id} />
      ))}
    </div>
  )
}
