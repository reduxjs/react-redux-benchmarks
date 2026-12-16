import { unstable_createStore as createStore } from 'react'
import { flushSync } from 'react-dom'
import { timed } from '../../../common/store-harness'
import * as c from '../constants'

// One store per form's text.
export const inputs = Array.from({ length: c.NUMBER_OF_INPUTS }, () =>
  createStore(''),
)

// A controlled textarea has to commit the keystroke synchronously: as a
// transition (the store.update default), React first restores the DOM value
// to the committed text and the transition then writes the new text, so
// every keystroke writes the DOM twice and the field lags. The PR's guidance
// for updates that must reach the DOM synchronously is flushSync, which is
// also what react-redux does here (useSyncExternalStore renders a store
// change from a discrete event synchronously).
export function updateInput(inputId: number, text: string) {
  timed('inputs/updateInput', () =>
    flushSync(() => inputs[inputId].update(text)),
  )
}
