import * as React from 'react'
import { legacy_createStore, type Action } from 'redux'
import { Provider, ReactReduxContext } from 'rr-stock'
import { useSyncExternalStoreWithSelector } from 'use-sync-external-store/with-selector.js'
import type { ArmController } from './driver'
import { COUNT, counts, params } from './params'
import { derive, initialState, type Row, type State } from './state'
import { rowSelector, singleStoreArm } from './singleStoreArm'

interface ReplaceAction extends Action<'replace'> {
  next: State
}

interface ReduxContextValue {
  store: { getState(): State }
  subscription: { addNestedSub(listener: () => void): () => void }
}

export interface UsesLayers {
  /** Each row reads ReactReduxContext with useContext, as useSelector does. */
  ctx: boolean
  /** Per-render useSelector extras: options destructure, useRef, the useCallback selector wrapper, useDebugValue. */
  wrap: boolean
  /** Subscribe through the Provider's Subscription (addNestedSub) instead of store.subscribe. */
  sub: boolean
}

const refEquality = (a: unknown, b: unknown) => a === b
const EMPTY = {}

/**
 * A Redux store read with useSyncExternalStoreWithSelector under react-redux's
 * Provider, adding one layer of useSelector at a time. With all three layers
 * this is useSelector 9.3.0's production path rebuilt in the arm.
 */
export function reduxUsesArm(
  layers: UsesLayers,
  library: string,
): ArmController {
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

  // Without the ctx layer, rows still need the Provider's Subscription for the
  // sub layer, so one component reads it once before the rows render.
  let captured: ReduxContextValue | null = null
  function Grab() {
    captured = React.useContext(
      ReactReduxContext,
    ) as unknown as ReduxContextValue
    return null
  }

  const useRow = (i: number): Row => {
    const options: { equalityFn?: (a: unknown, b: unknown) => boolean } = EMPTY
    const { equalityFn = refEquality } = layers.wrap
      ? options
      : { equalityFn: Object.is }
    const ctx = layers.ctx
      ? (React.useContext(ReactReduxContext) as unknown as ReduxContextValue)
      : captured
    const subscribe = layers.sub
      ? ctx!.subscription.addNestedSub
      : store.subscribe
    const selector = selectors[i]
    let select = selector
    if (layers.wrap) {
      React.useRef(true)
      select = React.useCallback(
        {
          [selector.name](state: State) {
            return selector(state)
          },
        }[selector.name],
        [selector],
      )
    }
    const row = useSyncExternalStoreWithSelector(
      subscribe,
      store.getState,
      store.getState,
      select,
      equalityFn,
    )
    if (layers.wrap) React.useDebugValue(row)
    return row
  }

  const adapter = {
    getState: store.getState,
    setState(updater: (s: State) => State) {
      store.dispatch({
        type: 'replace',
        next: updater(store.getState()),
      } as ReplaceAction)
    },
  }
  const arm = singleStoreArm(adapter, useRow, () => ({ library, layers }))
  return {
    ...arm,
    element: (
      <Provider store={store}>
        {layers.sub && !layers.ctx ? <Grab /> : null}
        {arm.element}
      </Provider>
    ),
  }
}
