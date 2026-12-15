import {
  combineReducers,
  createAction,
  createEntityAdapter,
  createSelector,
  createSlice,
  type EntityState,
  type ReducersMapObject,
} from '@reduxjs/toolkit'
import seedrandom from 'seedrandom'
import type { ChatConfig } from './config'

export interface Channel {
  id: number
  name: string
  topic: string
  memberIds: number[]
  lastMessageAt: number
}

export interface Reaction {
  emoji: string
  userIds: number[]
}

export interface Message {
  id: number
  channelId: number
  authorId: number
  text: string
  ts: number
  editedAt: number | null
  threadCount: number
  reactions: Reaction[]
}

export interface User {
  id: number
  name: string
  title: string
  avatarColor: string
}

export type Presence = 'online' | 'away' | 'offline'

export const channelsAdapter = createEntityAdapter<Channel>()
export const messagesAdapter = createEntityAdapter<Message>({
  sortComparer: (a, b) => a.ts - b.ts,
})
export const usersAdapter = createEntityAdapter<User>()

const EMOJI = ['👍', '🎉', '😂', '❤️', '👀', '🚀', '✅']
const WORDS =
  'the deploy is green again can someone review my pr after lunch we should ship this behind a flag the flaky test is back i think it is a race in the reducer'.split(
    ' ',
  )
const PRESENCE: Presence[] = ['online', 'away', 'offline']

export function generateInitialState(config: ChatConfig) {
  const rng = seedrandom('chat-channel-switch')
  const int = (n: number) => Math.floor(rng() * n)
  const sentence = () =>
    Array.from({ length: 4 + int(16) }, () => WORDS[int(WORDS.length)]).join(
      ' ',
    )

  const users: User[] = Array.from({ length: config.users }, (_, id) => ({
    id,
    name: `User ${id}`,
    title: id % 7 === 0 ? 'Engineering Manager' : 'Engineer',
    avatarColor: `hsl(${(id * 47) % 360} 60% 50%)`,
  }))

  const presence: Record<number, Presence> = {}
  for (const user of users) presence[user.id] = PRESENCE[int(3)]

  let messageId = 0
  let ts = 1_700_000_000_000
  const channels: Channel[] = []
  const byChannel: Record<number, EntityState<Message, number>> = {}
  const unread: Record<number, number> = {}

  for (let id = 0; id < config.channels; id++) {
    const memberIds = new Set<number>()
    while (memberIds.size < config.membersPerChannel) memberIds.add(int(config.users))
    const members = [...memberIds]
    const count =
      config.minMessagesPerChannel +
      int(config.maxMessagesPerChannel - config.minMessagesPerChannel + 1)
    const messages: Message[] = []
    for (let i = 0; i < count; i++) {
      ts += 1000 + int(60_000)
      const reactions: Reaction[] =
        rng() < config.reactionRate
          ? Array.from({ length: 1 + int(3) }, (_, r) => ({
              emoji: EMOJI[(r + int(EMOJI.length)) % EMOJI.length],
              userIds: Array.from({ length: 1 + int(6) }, () => members[int(members.length)]),
            }))
          : []
      messages.push({
        id: messageId++,
        channelId: id,
        authorId: members[int(members.length)],
        text: sentence(),
        ts,
        editedAt: rng() < 0.05 ? ts + 5000 : null,
        threadCount: rng() < 0.1 ? 1 + int(12) : 0,
        reactions,
      })
    }
    byChannel[id] = messagesAdapter.setAll(messagesAdapter.getInitialState(), messages)
    channels.push({
      id,
      name: `channel-${id}`,
      topic: sentence(),
      memberIds: members,
      lastMessageAt: ts,
    })
    unread[id] = int(4) === 0 ? 1 + int(30) : 0
  }

  return {
    channels: channelsAdapter.setAll(channelsAdapter.getInitialState(), channels),
    messages: { byChannel },
    users: usersAdapter.setAll(usersAdapter.getInitialState(), users),
    presence,
    unread,
    ui: { currentChannelId: 0, selfUserId: 0 },
    nextMessageId: messageId,
    nextTs: ts,
  }
}

export type InitialData = ReturnType<typeof generateInitialState>

// `extraReducers` adds root keys for scenario variants. The base scenario
// passes none, so its state shape is unchanged.
export function createRootReducer(
  initial: InitialData,
  extraReducers?: ReducersMapObject,
) {
  const channelsSlice = createSlice({
    name: 'channels',
    initialState: initial.channels,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(messageReceived, (state, action) => {
          const channel = state.entities[action.payload.channelId]
          if (channel) channel.lastMessageAt = action.payload.ts
        })
        .addCase(historyLoaded, (state, action) => {
          const channel = state.entities[action.payload.channelId]
          const last = action.payload.messages[action.payload.messages.length - 1]
          if (channel && last && last.ts > channel.lastMessageAt) {
            channel.lastMessageAt = last.ts
          }
        })
    },
  })

  const messagesSlice = createSlice({
    name: 'messages',
    initialState: initial.messages,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(messageReceived, (state, action) => {
          messagesAdapter.addOne(state.byChannel[action.payload.channelId], action.payload)
        })
        .addCase(historyLoaded, (state, action) => {
          messagesAdapter.addMany(
            state.byChannel[action.payload.channelId],
            action.payload.messages,
          )
        })
    },
  })

  const usersSlice = createSlice({
    name: 'users',
    initialState: initial.users,
    reducers: {},
  })

  const presenceSlice = createSlice({
    name: 'presence',
    initialState: initial.presence,
    reducers: {},
    extraReducers: (builder) => {
      builder.addCase(presenceChanged, (state, action) => {
        state[action.payload.userId] = action.payload.presence
      })
    },
  })

  const unreadSlice = createSlice({
    name: 'unread',
    initialState: initial.unread,
    reducers: {},
    extraReducers: (builder) => {
      builder
        .addCase(channelSelected, (state, action) => {
          state[action.payload] = 0
        })
        .addCase(messageReceived, (state, action) => {
          if (!action.meta.isCurrent) state[action.payload.channelId]++
        })
    },
  })

  const uiSlice = createSlice({
    name: 'ui',
    initialState: initial.ui,
    reducers: {},
    extraReducers: (builder) => {
      builder.addCase(channelSelected, (state, action) => {
        state.currentChannelId = action.payload
      })
    },
  })

  const reducers = {
    channels: channelsSlice.reducer,
    messages: messagesSlice.reducer,
    users: usersSlice.reducer,
    presence: presenceSlice.reducer,
    unread: unreadSlice.reducer,
    ui: uiSlice.reducer,
  }
  const rootReducer = combineReducers(reducers)
  if (!extraReducers) return rootReducer
  return combineReducers({
    ...reducers,
    ...extraReducers,
  }) as unknown as typeof rootReducer
}

export const channelSelected = createAction<number>('chat/channelSelected')
export const messageReceived = createAction(
  'chat/messageReceived',
  (message: Message, isCurrent: boolean, mentionsSelf = false) => ({
    payload: message,
    meta: { isCurrent, mentionsSelf },
  }),
)
// A page of messages fetched for a channel, for example on opening it.
export const historyLoaded = createAction<{
  channelId: number
  messages: Message[]
}>('chat/historyLoaded')
export const presenceChanged = createAction<{
  userId: number
  presence: Presence
}>('chat/presenceChanged')

export type RootState = ReturnType<ReturnType<typeof createRootReducer>>

// --- Selectors ---

export const channelSelectors = channelsAdapter.getSelectors(
  (state: RootState) => state.channels,
)
export const userSelectors = usersAdapter.getSelectors(
  (state: RootState) => state.users,
)

export const selectCurrentChannelId = (state: RootState) =>
  state.ui.currentChannelId

export const selectCurrentChannel = createSelector(
  [(state: RootState) => state.channels.entities, selectCurrentChannelId],
  (entities, id) => entities[id],
)

const EMPTY_IDS: number[] = []

export const selectMessageIdsForChannel = (state: RootState, channelId: number) =>
  state.messages.byChannel[channelId]?.ids ?? EMPTY_IDS

export const selectCurrentMemberIds = createSelector(
  [selectCurrentChannel],
  (channel) => channel?.memberIds ?? EMPTY_IDS,
)

const presenceRank: Record<Presence, number> = { online: 0, away: 1, offline: 2 }

export const selectSortedMemberIds = createSelector(
  [selectCurrentMemberIds, (state: RootState) => state.presence],
  (memberIds, presence) =>
    [...memberIds].sort(
      (a, b) => presenceRank[presence[a]] - presenceRank[presence[b]] || a - b,
    ),
)

export const selectOnlineMemberCount = createSelector(
  [selectCurrentMemberIds, (state: RootState) => state.presence],
  (memberIds, presence) => memberIds.filter((id) => presence[id] === 'online').length,
)

export const selectTotalUnread = createSelector(
  [(state: RootState) => state.unread],
  (unread) => Object.values(unread).reduce((a, b) => a + b, 0),
)

export const makeSelectReactionSummary = () =>
  createSelector(
    [
      (state: RootState, channelId: number, messageId: number) =>
        state.messages.byChannel[channelId].entities[messageId]?.reactions,
      (state: RootState) => state.ui.selfUserId,
    ],
    (reactions, selfUserId) =>
      (reactions ?? []).map((r) => ({
        emoji: r.emoji,
        count: r.userIds.length,
        mine: r.userIds.includes(selfUserId),
      })),
  )
