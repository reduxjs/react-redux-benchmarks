// Userland helpers for use(store) ports. None of this is React API; it is
// the kind of small library the PR expects to grow on top of stores.
import { unstable_createStore } from 'react'

export type Store<T> = PromiseLike<T> & { update(value: T): void }
const createStore = unstable_createStore as unknown as <T>(value: T) => Store<T>

// weakMemo(fn): one cached result per input object, shared by every caller.
// The store analog of a createSelector shared across components: many
// components derive the same thing from the same immutable value, and the
// work runs once per new input instead of once per component.
export function weakMemo<K extends object, V>(fn: (key: K) => V): (key: K) => V {
  const cache = new WeakMap<K, V>()
  return (key) => {
    if (cache.has(key)) return cache.get(key)!
    const value = fn(key)
    cache.set(key, value)
    return value
  }
}

// createKeyedDerived(keys, compute): one store per key holding compute(key).
// Components read `use(derived.get(key))`, a single subscription instead of
// reading every input the value is derived from. After writing the inputs,
// the writer calls refresh(affectedKeys); keys whose value didn't change
// (Object.is) aren't updated, so their readers don't re-render.
//
// This is the store analog of a per-row selector plus equality check, with
// the difference that the work runs only for the keys a write can affect,
// not for every subscriber on every dispatch.
export function createKeyedDerived<K, V>(
  keys: Iterable<K>,
  compute: (key: K) => V,
) {
  const values = new Map<K, V>()
  const stores = new Map<K, Store<V>>()
  for (const key of keys) {
    const value = compute(key)
    values.set(key, value)
    stores.set(key, createStore(value))
  }
  return {
    get(key: K): Store<V> {
      return stores.get(key)!
    },
    refresh(affected: Iterable<K>) {
      for (const key of affected) {
        const store = stores.get(key)
        if (store === undefined) continue
        const value = compute(key)
        if (!Object.is(value, values.get(key))) {
          values.set(key, value)
          store.update(value)
        }
      }
    },
  }
}
