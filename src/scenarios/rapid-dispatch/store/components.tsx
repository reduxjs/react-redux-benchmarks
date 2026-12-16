import React, { use } from 'react'
import * as s from './state'

export function ItemStatus({ itemId }: { itemId: number }) {
  const item = use(s.items[itemId])
  return (
    <div>
      #{item.id} {item.status} ({item.value})
    </div>
  )
}

export function CounterView() {
  return <div>Total: {use(s.total)}</div>
}

export function LastUpdated() {
  return <div>Updated: {use(s.lastUpdated)}</div>
}

export function LogCount() {
  return <div>Logs: {use(s.logCount)}</div>
}
