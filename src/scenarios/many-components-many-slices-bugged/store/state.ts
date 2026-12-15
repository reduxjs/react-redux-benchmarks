import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUMBER_OF_COMPONENTS } from '../constants'

// All counters in a single store (see index.tsx for why).
let values: number[] = new Array<number>(NUMBER_OF_COMPONENTS).fill(0)
export const counters = createStore(values)

export function increment(index: number) {
  timed(`counter_${index}/increment`, () => {
    values = values.slice()
    values[index]++
    counters.update(values)
  })
}
