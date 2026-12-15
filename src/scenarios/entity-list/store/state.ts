import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { preloadedState, type Item } from '../state'

type Store<T> = ReturnType<typeof createStore<T>>
export type ItemStore = Store<Item>

// The id list is one store and each entity is its own store, the
// normalized-entities shape with a store per entity. The parent passes each
// row its store, so a row subscribes only to its own item.
let ids: number[] = [...(preloadedState.ids as number[])]
const items = new Map<number, { store: ItemStore; value: Item }>()
for (const id of ids) {
  const value = preloadedState.entities[id]!
  items.set(id, { store: createStore(value), value })
}

export const idsStore = createStore(ids)
export const getItemStore = (id: number) => items.get(id)!.store
export const getIds = () => ids

function setItem(item: Item) {
  const entry = items.get(item.id)
  if (entry) {
    entry.value = item
    entry.store.update(item)
  } else {
    items.set(item.id, { store: createStore(item), value: item })
  }
}

function patch(id: number, changes: Partial<Item>) {
  const entry = items.get(id)
  if (entry) setItem({ ...entry.value, ...changes })
}

export function updateOne(update: { id: number; changes: Partial<Item> }) {
  timed('items/updateOne', () => patch(update.id, update.changes))
}

export function addOne(item: Item) {
  timed('items/addOne', () => {
    if (items.has(item.id)) return
    setItem(item)
    idsStore.update((ids = [...ids, item.id]))
  })
}

export function removeOne(id: number) {
  timed('items/removeOne', () => {
    if (!items.has(id)) return
    items.delete(id)
    idsStore.update((ids = ids.filter((x) => x !== id)))
  })
}

export function updateMany(updates: { id: number; changes: Partial<Item> }[]) {
  timed('items/updateMany', () => {
    for (const u of updates) patch(u.id, u.changes)
  })
}

// Like the entity adapter's setAll: the result holds exactly these items.
export function setAll(next: Item[]) {
  timed('items/setAll', () => {
    const keep = new Set(next.map((i) => i.id))
    for (const id of ids) if (!keep.has(id)) items.delete(id)
    for (const item of next) setItem(item)
    idsStore.update((ids = next.map((i) => i.id)))
  })
}
