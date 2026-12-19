import * as React from 'react'
import { unstable_createStore, use } from 'react'
import { runArm, type ArmController } from '../driver'
import { counts, COUNT, params } from '../params'
import { derive, initialState, nextRow, type Row } from '../state'
import { rowView, Tree } from '../tree'

type Store<T> = PromiseLike<T> & { update(value: T): void }
const createStore = unstable_createStore as unknown as <T>(value: T) => Store<T>

/**
 * One React store per entity (react/react#38728). A write touches only the
 * changed entities; the derivation runs in render. Mutant: every update
 * writes a new value into every mounted store.
 */
function storeArm(): ArmController {
  const current = initialState().rows
  const stores = current.map((row) => createStore(row))
  function RowC({ i }: { i: number }) {
    'use memo'
    const row = use(stores[i] as unknown as Promise<Row>)
    return rowView(row, derive(row, params.s))
  }
  const write = (i: number, tick: number) => {
    const next = nextRow(current[i], tick)
    current[i] = next
    stores[i].update(next)
    if (COUNT) counts.storeUpdates++
  }
  return {
    element: <Tree RowC={RowC} />,
    update(idxs, tick) {
      if (params.mutant) {
        for (let i = 0; i < params.n; i++) write(i, tick)
        return
      }
      for (let j = 0; j < idxs.length; j++) write(idxs[j], tick)
    },
    activation: () => ({
      library: 'React use(store) #38728 7e52f52e',
      hasCreateStore: typeof unstable_createStore === 'function',
    }),
  }
}

void runArm(storeArm())
