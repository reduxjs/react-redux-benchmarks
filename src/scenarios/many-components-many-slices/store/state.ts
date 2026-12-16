import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUMBER_OF_COMPONENTS } from '../constants'

// One store per Redux slice: each component reads only its own counter.
export const counters = Array.from({ length: NUMBER_OF_COMPONENTS }, () =>
  createStore(0),
)
const values = new Array<number>(NUMBER_OF_COMPONENTS).fill(0)

export function increment(index: number) {
  timed(`counter_${index}/increment`, () => counters[index].update(++values[index]))
}
