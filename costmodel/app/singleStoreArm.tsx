import * as React from 'react'
import type { ArmController } from './driver'
import { COUNT, counts, params } from './params'
import { applyUpdate, derive, type Row, type State } from './state'
import { rowView, Tree } from './tree'

type RowHook = (i: number) => Row

interface WholeStateStore {
  getState(): State
  setState(updater: (s: State) => State): void
}

/** Stable per-row selector that runs the derivation, as in the redux arms. */
export function rowSelector(i: number) {
  return (state: State): Row => {
    if (COUNT) counts.checks++
    const row = state.rows[i]
    derive(row, params.s)
    return row
  }
}

/** Mutant selector: returns the whole rows array, so every row re-renders on every update. */
export function allRowsSelector() {
  return (state: State): Row[] => {
    if (COUNT) counts.checks++
    return state.rows
  }
}

/**
 * Arm for a single external store holding the whole state, where every row
 * subscribes with its own selector. `useRow` is the library's hook bound to
 * the store; `update` writes the next state through the library's API.
 */
export function singleStoreArm(
  store: WholeStateStore,
  useRow: RowHook,
  activation: () => Record<string, unknown>,
): ArmController {
  function RowC({ i }: { i: number }) {
    const row = useRow(i)
    return rowView(row, row.price)
  }
  return {
    element: <Tree RowC={RowC} />,
    update(idxs, tick) {
      store.setState((s) => applyUpdate(s, idxs, tick))
    },
    activation,
  }
}
