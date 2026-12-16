import React, { useMemo } from 'react'
import { useSelector } from 'react-redux'
import { createSelector } from '@reduxjs/toolkit'

import { NUM_INSTRUMENTS } from '../constants'
import type { RootState, Instrument } from '../state'

// Same derive as stock, but split into an input selector (the row's instrument)
// and a memoized result function. Immer gives a changed instrument a new
// reference, so only the ~30 ticked rows re-run the 64-iteration scan.
function computeSignature(inst: Instrument): number {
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

const makeSelectRowSignature = (index: number) =>
  createSelector(
    [(state: RootState) => state.instruments[index]],
    computeSignature,
  )

function Row({ index }: { index: number }) {
  const selectSignature = useMemo(() => makeSelectRowSignature(index), [index])
  const signature = useSelector(selectSignature)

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
