import * as React from 'react'
import { legacy_createStore, type Action } from 'redux'
import type { ArmController } from './driver'
import { COUNT, counts, params } from './params'
import {
  applyUpdate,
  derive,
  initialState,
  type Row,
  type State,
} from './state'
import { rowView, Tree } from './tree'

interface TickAction extends Action<'tick'> {
  idxs: Int32Array
  tick: number
}

interface ReduxLib {
  Provider: React.ComponentType<{
    store: ReturnType<typeof legacy_createStore>
    children?: React.ReactNode
  }>
  useSelector: <R>(selector: (state: State) => R) => R
}

/**
 * One stable selector per row, written by hand (no compiler). The selector
 * runs the derivation, so its cost lands wherever the library runs selectors.
 * Mutants: under stock react-redux the selector returns a fresh copy, so every
 * row re-renders on every dispatch; under signals it also sums every row's
 * price, so every selector depends on every element and reruns on every
 * dispatch.
 */
function makeSelector(i: number) {
  if (params.mutant && params.arm.startsWith('rr-scan')) {
    return (state: State): Row => {
      if (COUNT) counts.checks++
      const row = state.rows[i]
      derive(row, params.s)
      return { ...row }
    }
  }
  if (params.mutant) {
    return (state: State): Row => {
      if (COUNT) counts.checks++
      const rows = state.rows
      let total = 0
      for (let k = 0; k < rows.length; k++) total += rows[k].price
      const row = rows[i]
      derive(row, params.s + (total & 0))
      return row
    }
  }
  return (state: State): Row => {
    if (COUNT) counts.checks++
    const row = state.rows[i]
    derive(row, params.s)
    return row
  }
}

export function reduxArm(
  lib: ReduxLib,
  extra: Partial<ArmController> = {},
): ArmController {
  const reducer = (state: State | undefined, action: Action): State => {
    if (action.type === 'tick') {
      const a = action as TickAction
      return applyUpdate(state!, a.idxs, a.tick)
    }
    return state!
  }
  const store = legacy_createStore(reducer, initialState())
  const selectors = Array.from({ length: params.n }, (_, i) => makeSelector(i))
  function RowC({ i }: { i: number }) {
    'use memo'
    const row = lib.useSelector(selectors[i])
    return rowView(row, row.price)
  }
  return {
    element: (
      <lib.Provider store={store}>
        <Tree RowC={RowC} />
      </lib.Provider>
    ),
    update(idxs, tick) {
      store.dispatch({ type: 'tick', idxs, tick } as TickAction)
    },
    activation: () => ({}),
    ...extra,
  }
}
