import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { runArm } from '../driver'
import { params } from '../params'
import { allRowsSelector, rowSelector, singleStoreArm } from '../singleStoreArm'
import { initialState } from '../state'

/**
 * Zustand v5 `useStore(store, selector)`: plain useSyncExternalStore, so the
 * selector runs in each subscriber's change check and again when the row
 * renders. Mutant: the selector returns the rows array, so every row renders.
 */
const store = createStore(() => initialState())
const selectors = Array.from({ length: params.n }, (_, i) => rowSelector(i))
const all = allRowsSelector()
const useRow = params.mutant
  ? (i: number) => useStore(store, all)[i]
  : (i: number) => useStore(store, selectors[i])

void runArm(
  singleStoreArm(store, useRow, () => ({
    library: 'zustand 5.1.0 useStore',
    useStoreName: useStore.name,
  })),
)
