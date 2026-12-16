import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'

// Same as the reducer in ../stateSlice.ts, run synchronously by update().
export const counter = createStore(0, (count: number, _action: 'increment') => count + 1)

export function increment() {
  timed('counter/increment', () => counter.update('increment'))
}
