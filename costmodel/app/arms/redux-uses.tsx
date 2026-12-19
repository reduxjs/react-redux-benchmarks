import { legacy_createStore, type Action } from 'redux'
import { useSyncExternalStoreWithSelector } from 'use-sync-external-store/with-selector.js'
import { runArm } from '../driver'
import { COUNT, counts, params } from '../params'
import { derive, initialState, type Row, type State } from '../state'
import { rowSelector, singleStoreArm } from '../singleStoreArm'

interface ReplaceAction extends Action<'replace'> {
  next: State
}

/**
 * A Redux store read with useSyncExternalStoreWithSelector directly: each row
 * subscribes with `store.subscribe` and selects from `store.getState`. Same
 * store and hook as react-redux's useSelector, without the Provider,
 * Subscription and useSelector wrapper. Mutant: the selector returns a fresh
 * copy, so every row renders.
 */
const reducer = (state: State | undefined, action: Action): State =>
  action.type === 'replace' ? (action as ReplaceAction).next : state!
const store = legacy_createStore(reducer, initialState())
const selectors = params.mutant
  ? Array.from({ length: params.n }, (_, i) => (state: State): Row => {
      if (COUNT) counts.checks++
      const row = state.rows[i]
      derive(row, params.s)
      return { ...row }
    })
  : Array.from({ length: params.n }, (_, i) => rowSelector(i))
const useRow = (i: number) =>
  useSyncExternalStoreWithSelector(
    store.subscribe,
    store.getState,
    store.getState,
    selectors[i],
    Object.is,
  )

const adapter = {
  getState: store.getState,
  setState(updater: (s: State) => State) {
    store.dispatch({
      type: 'replace',
      next: updater(store.getState()),
    } as ReplaceAction)
  },
}

void runArm(
  singleStoreArm(adapter, useRow, () => ({
    library: 'redux 5 store + useSyncExternalStoreWithSelector',
    hookName: useSyncExternalStoreWithSelector.name,
  })),
)
