import { configureStore, createNextState, createSlice } from '@reduxjs/toolkit'
import { dispatchTimingMiddleware } from '../../../common/dispatch-timing'
import {
  channelSelected,
  createRootReducer,
  messageReceived,
  presenceChanged,
  type InitialData,
} from '../../chat-channel-switch/state'
import type { ChatStore } from '../../chat-channel-switch/driver'
import {
  createHeavySidebarReducers,
  type HeavySidebarState,
} from '../state'

// Per-channel aggregates the sidebar rows read, kept in Redux state and
// updated incrementally by a cross-slice reducer.
export interface Derived {
  onlineCounts: Record<number, number>
  mentionCounts: Record<number, number>
  // user id -> channels the user belongs to (static inverted index)
  channelsOfUser: Record<number, number[]>
}

export type TunedState = HeavySidebarState & { derived: Derived }

function buildDerived(
  initial: InitialData,
  mentions: HeavySidebarState['mentions'],
): Derived {
  const onlineCounts: Record<number, number> = {}
  const mentionCounts: Record<number, number> = {}
  const channelsOfUser: Record<number, number[]> = {}
  for (const id of initial.channels.ids) {
    const channel = initial.channels.entities[id]
    let online = 0
    for (const userId of channel.memberIds) {
      if (initial.presence[userId] === 'online') online++
      ;(channelsOfUser[userId] ??= []).push(id)
    }
    onlineCounts[id] = online
    mentionCounts[id] = 0
  }
  for (const mention of Object.values(mentions)) {
    mentionCounts[mention.channelId]++
  }
  return { onlineCounts, mentionCounts, channelsOfUser }
}

export function createTunedStore(initial: InitialData, initialMentions: number) {
  const heavy = createHeavySidebarReducers(initial, initialMentions)
  const initialMentionState = heavy.mentions(undefined, { type: '@@init' })
  const derivedSlice = createSlice({
    name: 'derived',
    initialState: buildDerived(initial, initialMentionState),
    reducers: {},
  })
  const base = createRootReducer(initial, {
    ...heavy,
    derived: derivedSlice.reducer,
  }) as unknown as (state: any, action: any) => TunedState

  // Cross-slice reducer: derived values depend on the previous presence and
  // mentions, so they are updated after the slice reducers ran.
  const rootReducer = (state: TunedState | undefined, action: any): TunedState => {
    const next = base(state, action)
    if (!state) return next
    let derived = next.derived
    if (presenceChanged.match(action)) {
      const { userId, presence } = action.payload
      const delta =
        (presence === 'online' ? 1 : 0) -
        (state.presence[userId] === 'online' ? 1 : 0)
      if (delta !== 0) {
        derived = createNextState(derived, (draft) => {
          for (const channelId of draft.channelsOfUser[userId] ?? []) {
            draft.onlineCounts[channelId] += delta
          }
        })
      }
    } else if (messageReceived.match(action)) {
      if (
        action.meta.mentionsSelf &&
        !action.meta.isCurrent &&
        !(action.payload.id in state.mentions)
      ) {
        const channelId = action.payload.channelId
        derived = createNextState(derived, (draft) => {
          draft.mentionCounts[channelId]++
        })
      }
    } else if (channelSelected.match(action)) {
      if (derived.mentionCounts[action.payload] !== 0) {
        derived = createNextState(derived, (draft) => {
          draft.mentionCounts[action.payload] = 0
        })
      }
    }
    return derived === next.derived ? next : { ...next, derived }
  }

  return configureStore({
    reducer: rootReducer,
    middleware: (gdm) =>
      gdm({ immutabilityCheck: false, serializableCheck: false }).concat(
        dispatchTimingMiddleware,
      ),
  }) as unknown as ChatStore
}
