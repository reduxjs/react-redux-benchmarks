import { useStoreWithEqualityFn } from 'zustand/traditional'
import { createStore } from 'zustand/vanilla'
import { runArm } from '../driver'
import { COUNT, counts, params } from '../params'
import { derive, initialState, type Row, type State } from '../state'
import { rowSelector, singleStoreArm } from '../singleStoreArm'

/**
 * Zustand `useStoreWithEqualityFn` (zustand/traditional):
 * useSyncExternalStoreWithSelector, the same hook react-redux's useSelector
 * uses, without react-redux's Provider and Subscription. Mutant: the selector
 * returns a fresh copy, so every row renders.
 */
const store = createStore(() => initialState())
const selectors = params.mutant
  ? Array.from({ length: params.n }, (_, i) => (state: State): Row => {
      if (COUNT) counts.checks++
      const row = state.rows[i]
      derive(row, params.s)
      return { ...row }
    })
  : Array.from({ length: params.n }, (_, i) => rowSelector(i))
const useRow = (i: number) =>
  useStoreWithEqualityFn(store, selectors[i], Object.is)

void runArm(
  singleStoreArm(store, useRow, () => ({
    library: 'zustand 5.1.0 useStoreWithEqualityFn',
    hookName: useStoreWithEqualityFn.name,
  })),
)
