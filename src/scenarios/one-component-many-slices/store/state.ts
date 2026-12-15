import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUMBER_OF_SLICES } from '../constants'

// One store per Redux slice. All 20000 exist, as in the Redux version, but an
// update touches only its own store: there is no root reducer that visits
// every slice on each dispatch.
export const counters = Array.from({ length: NUMBER_OF_SLICES }, () =>
  createStore(0, (count: number, _action: 'increment') => count + 1),
)

export function incrementFirstSlice() {
  timed('counter_0/increment', () => counters[0].update('increment'))
}
