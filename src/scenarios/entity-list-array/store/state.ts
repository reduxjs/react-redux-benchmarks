import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { rootReducer, type Item } from '../state'

type Store<T> = ReturnType<typeof createStore<T>>
export type ItemStore = Store<Item>
export interface Entry {
  id: number
  store: ItemStore
}

// The Redux version keeps a plain Item[] and each row finds its item by id.
// Here the list store holds an array of { id, store } entries, one store per
// item, and each row is handed its item's store.
//
// `items` mirrors the Redux array (same order and values) for the driver.
let items: Item[] = rootReducer(undefined, { type: '@@init' })
const stores = new Map<number, ItemStore>()
const entryFor = (item: Item): Entry => {
  let store = stores.get(item.id)
  if (!store) {
    store = createStore(item)
    stores.set(item.id, store)
  }
  return { id: item.id, store }
}
let entries: Entry[] = items.map(entryFor)

export const listStore = createStore(entries)
export const getItems = () => items

function patch(id: number, changes: Partial<Item>) {
  const index = items.findIndex((i) => i.id === id)
  if (index === -1) return
  const next = { ...items[index], ...changes }
  items = items.slice()
  items[index] = next
  stores.get(id)!.update(next)
}

export function updateOne(update: { id: number; changes: Partial<Item> }) {
  timed('items/updateOne', () => patch(update.id, update.changes))
}

export function addOne(item: Item) {
  timed('items/addOne', () => {
    items = [...items, item]
    listStore.update((entries = [...entries, entryFor(item)]))
  })
}

export function removeOne(id: number) {
  timed('items/removeOne', () => {
    const index = items.findIndex((i) => i.id === id)
    if (index === -1) return
    items = items.filter((_, i) => i !== index)
    stores.delete(id)
    listStore.update((entries = entries.filter((_, i) => i !== index)))
  })
}

export function updateMany(updates: { id: number; changes: Partial<Item> }[]) {
  timed('items/updateMany', () => {
    for (const u of updates) patch(u.id, u.changes)
  })
}

export function setAll(next: Item[]) {
  timed('items/setAll', () => {
    const keep = new Set(next.map((i) => i.id))
    for (const id of stores.keys()) if (!keep.has(id)) stores.delete(id)
    items = next
    for (const item of next) stores.get(item.id)?.update(item)
    listStore.update((entries = next.map(entryFor)))
  })
}
