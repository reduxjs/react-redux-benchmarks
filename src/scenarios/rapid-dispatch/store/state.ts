import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUM_ITEMS } from '../constants'
import type { ItemEntry } from '../state'

// The Redux state split at the granularity the components read:
// - items.list   -> one store per item (ItemStatus reads one item)
// - items.lastUpdated, counters.total, log.count -> one store each
// - counters.a/b/c and log.entries are never rendered; they stay plain
//   module state, as nothing subscribes to them.
const itemValues: ItemEntry[] = Array.from({ length: NUM_ITEMS }, (_, i) => ({
  id: i,
  value: 0,
  status: 'idle' as const,
}))
export const items = itemValues.map((item) => createStore(item))
export const lastUpdated = createStore(Date.now())
export const total = createStore(0)
export const logCount = createStore(0)

const counters = { a: 0, b: 0, c: 0 }
const logEntries: string[] = []

function setItem(id: number, patch: Partial<ItemEntry>) {
  const item = itemValues[id]
  if (!item) return
  itemValues[id] = { ...item, ...patch }
  items[id].update(itemValues[id])
}

export const setStatus = (id: number, status: ItemEntry['status']) =>
  timed('items/setStatus', () => setItem(id, { status }))

export const updateValue = (id: number, value: number) =>
  timed('items/updateValue', () => setItem(id, { value }))

export const touch = () =>
  timed('items/touch', () => lastUpdated.update(Date.now()))

// The Redux listener cascade (incrementA -> incrementB -> incrementC ->
// updateTotal + append). The listener middleware sits outside the timing
// middleware, so each step is a separate top-level dispatch there; here each
// step is its own timed() update, run synchronously in the same order.
export const incrementA = () => {
  timed('counters/incrementA', () => {
    counters.a += 1
  })
  timed('counters/incrementB', () => {
    counters.b += 1
  })
  timed('counters/incrementC', () => {
    counters.c += 1
  })
  timed('counters/updateTotal', () =>
    total.update(counters.a + counters.b + counters.c),
  )
  timed('log/append', () => {
    logEntries.push(`cascade complete at ${Date.now()}`)
    logCount.update(logEntries.length)
  })
}
