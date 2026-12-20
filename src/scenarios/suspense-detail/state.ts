import { createSlice, PayloadAction } from '@reduxjs/toolkit'

export const DETAIL_IDS = 30

interface DetailState {
  syncId: number
  deferredId: number
}

const initialState: DetailState = { syncId: 0, deferredId: 0 }

const detailSlice = createSlice({
  name: 'detail',
  initialState,
  reducers: {
    // The panel reading syncId suspends in place and shows its fallback.
    selectSync(state, action: PayloadAction<number>) {
      state.syncId = action.payload
    },
    // The panel reading deferredId renders it through useDeferredValue, so
    // React keeps the old detail on screen until the data arrives.
    selectDeferred(state, action: PayloadAction<number>) {
      state.deferredId = action.payload
    },
  },
})

export const { selectSync, selectDeferred } = detailSlice.actions

export const rootReducer = { detail: detailSlice.reducer }

export type RootState = { detail: DetailState }
