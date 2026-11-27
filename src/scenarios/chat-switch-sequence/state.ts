import { createAction, createSlice } from '@reduxjs/toolkit'
import type { InitialData, RootState } from '../chat-channel-switch/state'

// Last-read timestamp per channel. Messages newer than it show as unread.
export type ReadMarkers = Record<number, number>

export type SequenceState = RootState & { readMarkers: ReadMarkers }

export const channelMarkedRead = createAction<{ channelId: number; ts: number }>(
  'chat/channelMarkedRead',
)

export function createSequenceReducers(initial: InitialData) {
  const readMarkers: ReadMarkers = {}
  for (const id of initial.channels.ids) {
    readMarkers[id] = initial.channels.entities[id].lastMessageAt
  }

  const readMarkersSlice = createSlice({
    name: 'readMarkers',
    initialState: readMarkers,
    reducers: {},
    extraReducers: (builder) => {
      builder.addCase(channelMarkedRead, (state, action) => {
        state[action.payload.channelId] = action.payload.ts
      })
    },
  })

  return { readMarkers: readMarkersSlice.reducer }
}
