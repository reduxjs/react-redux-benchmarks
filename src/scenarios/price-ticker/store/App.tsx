import React, { use } from 'react'
import { NUM_INSTRUMENTS } from '../constants'
import type { Instrument } from '../state'
import { instruments } from './state'

// The same derive as ../App.tsx, applied to the row's instrument instead of
// the root state. It only runs when the row renders, which is when its
// instrument changed.
function rowSignature(inst: Instrument): number {
  const h = inst.history
  let min = Infinity
  let max = -Infinity
  let sum = 0
  for (let i = 0; i < h.length; i++) {
    const v = h[i]
    if (v < min) min = v
    if (v > max) max = v
    sum += v
  }
  const last = h[h.length - 1]
  const sma = sum / h.length
  const changePct = (last - inst.open) / inst.open
  const range = max - min || 1
  const sparkPos = (last - min) / range
  return Math.round((sma * 1e4 + changePct * 1e3 + sparkPos * 100) * 100)
}

function Row({ index }: { index: number }) {
  const signature = rowSignature(use(instruments[index]))
  return <div>{signature}</div>
}

function App() {
  return (
    <div>
      {Array.from({ length: NUM_INSTRUMENTS }, (_, index) => (
        <Row key={index} index={index} />
      ))}
    </div>
  )
}

export default App
