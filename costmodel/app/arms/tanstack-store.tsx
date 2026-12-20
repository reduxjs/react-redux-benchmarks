import { createStore } from '@tanstack/store'
import { useSelector } from '@tanstack/react-store'
import { runArm } from '../driver'
import { COUNT, counts, params } from '../params'
import { derive, initialState, type Row, type State } from '../state'
import { rowSelector, singleStoreArm } from '../singleStoreArm'

/**
 * TanStack Store: one store holding the whole state; each row reads it with
 * `useSelector(store, selector)` (useSyncExternalStoreWithSelector over the
 * store's atom subscription). Mutant: the selector returns a fresh copy, so
 * every row renders.
 */
const store = createStore(initialState())
const selectors = params.mutant
  ? Array.from({ length: params.n }, (_, i) => (state: State): Row => {
      if (COUNT) counts.checks++
      const row = state.rows[i]
      derive(row, params.s)
      return { ...row }
    })
  : Array.from({ length: params.n }, (_, i) => rowSelector(i))
const useRow = (i: number) => useSelector(store, selectors[i])

void runArm(
  singleStoreArm(store, useRow, () => ({
    library:
      '@tanstack/store 0.11.3 + @tanstack/react-store 0.11.4 useSelector',
    hookName: useSelector.name,
  })),
)
