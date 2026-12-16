import React, { use } from 'react'
import { listStore, type ItemStore } from './state'

function ItemRow({ item }: { item: ItemStore }) {
  const { label, value } = use(item)
  return (
    <div>
      {label}: {value}
    </div>
  )
}

export function ItemList() {
  const entries = use(listStore)
  return (
    <div>
      {entries.map(({ id, store }) => (
        <ItemRow key={id} item={store} />
      ))}
    </div>
  )
}
