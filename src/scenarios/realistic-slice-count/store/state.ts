import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUMBER_OF_SLICES } from '../constants'

// Each Redux slice becomes a group of stores, one per nested object the
// components read: `counter`, `meta` and `settings`. A component subscribes
// to the slice's `settings` plus either `counter` or `meta`, never to the
// slices it doesn't render.
function createFeature(index: number) {
  let counter = 0
  let meta = { label: `feature ${index}`, updatedAt: 0 }
  let settings = { enabled: index % 2 === 0, threshold: index }
  const stores = {
    counter: createStore(counter),
    meta: createStore(meta),
    settings: createStore(settings),
  }
  return {
    stores,
    increment() {
      counter += 1
      meta = { ...meta, updatedAt: counter }
      stores.counter.update(counter)
      stores.meta.update(meta)
    },
    toggle() {
      settings = { ...settings, enabled: !settings.enabled }
      stores.settings.update(settings)
    },
  }
}

export const features = Array.from({ length: NUMBER_OF_SLICES }, (_, i) =>
  createFeature(i),
)

export const incrementActions = features.map(
  (f, i) => () => timed(`feature_${i}/increment`, f.increment),
)
export const toggleActions = features.map(
  (f, i) => () => timed(`feature_${i}/toggle`, f.toggle),
)
