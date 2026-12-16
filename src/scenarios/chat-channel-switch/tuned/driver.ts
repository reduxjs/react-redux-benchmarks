import { configureStore, type ReducersMapObject } from '@reduxjs/toolkit'

import { dispatchTimingMiddleware } from '../../../common/dispatch-timing'
import type { InitialData } from '../state'
import { createRootReducer } from './state'

// Same store configuration as stock, wired to the tuned reducer. The driver
// itself (RNG order, actions, timing) is reused from stock unchanged.
export { createChatDriver, sleep } from '../driver'

export function createChatStore(
  initial: InitialData,
  extraReducers?: ReducersMapObject,
) {
  return configureStore({
    reducer: createRootReducer(initial, extraReducers),
    middleware: (gdm) =>
      gdm({ immutabilityCheck: false, serializableCheck: false }).concat(
        dispatchTimingMiddleware,
      ),
  })
}
