import * as React from 'react'
import { Provider, useAtomValue } from 'jotai/react'
import { atom, createStore } from 'jotai/vanilla'
import { runArm, type ArmController } from '../driver'
import { counts, COUNT, params } from '../params'
import { derive, initialState, nextRow } from '../state'
import { rowView, Tree } from '../tree'

/**
 * Jotai: one primitive atom per entity. A write sets only the changed rows'
 * atoms; each row reads its own atom and runs the derivation in render.
 * Mutant: every update writes a new value into every mounted atom.
 */
function jotaiArm(): ArmController {
  const current = initialState().rows
  const atoms = current.map((row) => atom(row))
  const store = createStore()
  function RowC({ i }: { i: number }) {
    const row = useAtomValue(atoms[i])
    return rowView(row, derive(row, params.s))
  }
  const write = (i: number, tick: number) => {
    const next = nextRow(current[i], tick)
    current[i] = next
    store.set(atoms[i], next)
    if (COUNT) counts.storeUpdates++
  }
  return {
    element: (
      <Provider store={store}>
        <Tree RowC={RowC} />
      </Provider>
    ),
    update(idxs, tick) {
      if (params.mutant) {
        for (let i = 0; i < params.n; i++) write(i, tick)
        return
      }
      for (let j = 0; j < idxs.length; j++) write(idxs[j], tick)
    },
    activation: () => ({
      library: 'jotai 3.1.0 atom per row',
      hookName: useAtomValue.name,
    }),
  }
}

void runArm(jotaiArm())
