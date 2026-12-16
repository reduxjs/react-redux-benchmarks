import React, { use } from 'react'
import { getItemStore, idsStore, type ItemStore } from './state'

function ItemRow({ item }: { item: ItemStore }) {
  const { label, value } = use(item)
  return (
    <div>
      {label}: {value}
    </div>
  )
}

export function ItemList() {
  const ids = use(idsStore)
  return (
    <div>
      {ids.map((id) => (
        <ItemRow key={id} item={getItemStore(id)} />
      ))}
    </div>
  )
}
