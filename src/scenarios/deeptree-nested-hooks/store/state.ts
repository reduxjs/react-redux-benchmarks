import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import * as c from '../constants'
// The Redux action creators double as the workload generator: they pick the
// random counter, string and character, so both versions replay the same
// sequence. Their payloads are applied to stores below.
import { incrementRandomCounter as randomIncrement } from '../counters'
import {
  appendRandomCharacter as randomAppend,
  appendRandomCharToMany as randomAppendMany,
} from '../strings'

type Store<T> = ReturnType<typeof createStore<T>>

// One store per counter.
export const counters: Store<number>[] = Array.from(
  { length: c.NUMBER_OF_SLICES },
  () => createStore(0),
)
const counterValues: number[] = Array(c.NUMBER_OF_SLICES).fill(0)

function bump(counterId: number) {
  counterValues[counterId] = (counterValues[counterId] || 0) + 1
  counters[counterId]?.update(counterValues[counterId])
}

// One store per text field, created when its TextDisplay first asks for it.
// `stringValues` mirrors the Redux `strings` slice exactly, including the
// numeric keys appendMany writes into it, because appendMany walks
// Object.keys() and the key order decides which strings it touches.
const stringStores = new Map<string, Store<string | undefined>>()
const stringValues: Record<string, any> = {}

export function getStringStore(stringId: string) {
  let store = stringStores.get(stringId)
  if (!store) {
    store = createStore<string | undefined>(undefined)
    stringStores.set(stringId, store)
  }
  return store
}

function setString(stringId: string, value: any) {
  stringValues[stringId] = value
  stringStores.get(stringId)?.update(value)
}

export function initializeString(stringId: string) {
  timed('strings/initialize', () => setString(stringId, 'a'))
}

export function incrementRandomCounter() {
  const { payload } = randomIncrement()
  timed('counters/increment', () => bump(payload.counterId))
}

export function incrementMany(mod: number) {
  timed('counters/incrementMany', () => {
    for (let counterId = 0; counterId < c.NUMBER_OF_SLICES; counterId++) {
      if (counterId % mod === 0) bump(counterId)
    }
  })
}

export function appendRandomCharacter() {
  const { payload } = randomAppend()
  timed('strings/append', () => {
    const { stringId, character } = payload
    if (stringValues[stringId]) {
      setString(stringId, stringValues[stringId] + character)
    }
  })
}

export function appendMany() {
  const { payload } = randomAppendMany(4)
  timed('strings/appendMany', () => {
    const { mod, character } = payload
    const keys = Object.keys(stringValues)
    keys.forEach((stringId, index) => {
      if (index % mod === 0) setString(stringId, stringValues[stringId] + character)
    })
    // Same as the Redux reducer: it also writes numeric keys into strings.
    for (let counterId = 0; counterId < c.NUMBER_OF_SLICES; counterId++) {
      if (counterId % mod === 0) {
        stringValues[counterId] = (stringValues[counterId] || 0) + 1
      }
    }
  })
}
