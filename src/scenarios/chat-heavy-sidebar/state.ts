import { createAction, createSelector, createSlice } from '@reduxjs/toolkit'
import seedrandom from 'seedrandom'
import {
  channelSelected,
  messageReceived,
  type InitialData,
  type RootState,
} from '../chat-channel-switch/state'

// An unread message that mentions the current user, keyed by message id.
export interface Mention {
  id: number
  channelId: number
}

export type Mentions = Record<number, Mention>

export interface Layout {
  sidebarOpen: boolean
}

export type HeavySidebarState = RootState & {
  mentions: Mentions
  layout: Layout
}

export const sidebarToggled = createAction<boolean>('chat/sidebarToggled')

export function createHeavySidebarReducers(
  initial: InitialData,
  initialMentions: number,
) {
  const rng = seedrandom('chat-heavy-sidebar')
  const channelIds = initial.channels.ids
  const mentions: Mentions = {}
  for (let i = 0; i < initialMentions; i++) {
    const channelId = channelIds[Math.floor(rng() * channelIds.length)]
    if (channelId === initial.ui.currentChannelId) continue
    const messageIds = initial.messages.byChannel[channelId].ids
    const id = messageIds[Math.floor(rng() * messageIds.length)]
    mentions[id] = { id, channelId }
  }

  const mentionsSlice = createSlice({
    name: 'mentions',
    initialState: mentions,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(messageReceived, (state, action) => {
          if (action.meta.mentionsSelf && !action.meta.isCurrent) {
            const { id, channelId } = action.payload
            state[id] = { id, channelId }
          }
        })
        .addCase(channelSelected, (state, action) => {
          for (const mention of Object.values(state)) {
            if (mention.channelId === action.payload) delete state[mention.id]
          }
        })
    },
  })

  const layoutSlice = createSlice({
    name: 'layout',
    initialState: { sidebarOpen: true } as Layout,
    reducers: {},
    extraReducers: (builder) => {
      builder.addCase(sidebarToggled, (state, action) => {
        state.sidebarOpen = action.payload
      })
    },
  })

  return { mentions: mentionsSlice.reducer, layout: layoutSlice.reducer }
}

// Mention counts for every channel, computed once per `mentions` reference
// and shared by all rows.
export const selectMentionCounts = createSelector(
  [(state: HeavySidebarState) => state.mentions],
  (mentions) => {
    const counts: Record<number, number> = {}
    for (const mention of Object.values(mentions)) {
      counts[mention.channelId] = (counts[mention.channelId] ?? 0) + 1
    }
    return counts
  },
)

export const selectMentionCount = (state: HeavySidebarState, channelId: number) =>
  selectMentionCounts(state)[channelId] ?? 0

export type MentionCountMode = 'enumerate' | 'memo' | 'split'

export interface ChannelRowView {
  name: string
  topic: string
  unread: number
  mentionCount: number
  memberCount: number
  onlineCount: number
  preview: string
  lastMessageAt: number
}

// Deliberately heavy and unmemoized, in the style of a row selector written
// inline: it walks the member list and the whole mentions map and returns a
// new object every call, so it relies on shallowEqual to avoid re-renders.
//
// `mentionCounts` picks where the mention count comes from: 'enumerate'
// walks the mentions map in every row, 'memo' reads the shared memoized
// counts, and 'split' leaves the count out (the row reads it with a
// separate hook).
export function selectChannelRowView(
  state: HeavySidebarState,
  channelId: number,
  mentionCounts: MentionCountMode = 'enumerate',
): ChannelRowView {
  const channel = state.channels.entities[channelId]
  let onlineCount = 0
  for (const userId of channel.memberIds) {
    if (state.presence[userId] === 'online') onlineCount++
  }
  let mentionCount = 0
  if (mentionCounts === 'enumerate') {
    for (const mention of Object.values(state.mentions)) {
      if (mention.channelId === channelId) mentionCount++
    }
  } else if (mentionCounts === 'memo') {
    mentionCount = selectMentionCount(state, channelId)
  }
  const preview = channel.memberIds
    .slice(0, 3)
    .map((userId) => state.users.entities[userId].name)
    .join(', ')
  return {
    name: channel.name,
    topic: channel.topic,
    unread: state.unread[channelId],
    mentionCount,
    memberCount: channel.memberIds.length,
    onlineCount,
    preview,
    lastMessageAt: channel.lastMessageAt,
  }
}
