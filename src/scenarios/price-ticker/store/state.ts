import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUM_INSTRUMENTS, PRICES_PER_TICK, HISTORY_LENGTH } from '../constants'
import type { Instrument } from '../state'

// Same symbols, seed and PRNG as ../state.ts, so the initial board matches.
const CCY = ['EUR', 'USD', 'GBP', 'JPY', 'CHF', 'AUD', 'CAD', 'NZD']
function makeSymbol(i: number) {
  return `${CCY[i % CCY.length]}/${CCY[(i * 7 + 3) % CCY.length]}#${i}`
}
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rng = mulberry32(0xc0ffee)

// Current value of every instrument, for the writer's read-modify-write.
const current: Instrument[] = Array.from({ length: NUM_INSTRUMENTS }, (_, i) => {
  const base = 0.5 + rng() * 1.5
  return {
    symbol: makeSymbol(i),
    open: base,
    price: base,
    history: Array.from({ length: HISTORY_LENGTH }, () => base),
  }
})

// One store per instrument. A row subscribes only to its own instrument, so a
// tick notifies the rows whose price moved and no others; the Redux version
// re-runs all NUM_INSTRUMENTS row selectors on every tick.
export const instruments = current.map((inst) => createStore(inst))

let tickSeed = 1

export function tick() {
  timed('market/tick', () => {
    const n = current.length
    for (let k = 0; k < PRICES_PER_TICK; k++) {
      tickSeed = (tickSeed * 1103515245 + 12345) & 0x7fffffff
      const index = tickSeed % n
      const inst = current[index]
      const drift = (((tickSeed >>> 8) & 0xff) / 255 - 0.5) * 0.004
      const price = Math.max(0.0001, inst.price * (1 + drift))
      const history = inst.history.slice()
      history.push(price)
      if (history.length > HISTORY_LENGTH) history.shift()
      const next = { ...inst, price, history }
      current[index] = next
      instruments[index].update(next)
    }
  })
}
