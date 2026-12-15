import {
  combineReducers,
  createEntityAdapter,
  createSlice,
  type ReducersMapObject,
} from '@reduxjs/toolkit'
import {
  channelSelected,
  historyLoaded,
  messageReceived,
  presenceChanged,
  type InitialData,
  type Message,
} from '../state'

export * from '../state'

// Messages never need re-sorting: generateInitialState emits each channel's
// messages with strictly increasing `ts` (ts += 1000 + int(60000)), and the
// driver's newMessage does `ts += 1000` on a counter that starts at the
// initial state's last ts, so every messageReceived/historyLoaded payload is
// newer than anything in state and batches are themselves ascending. Insertion
// order therefore equals ts order, which is exactly what the stock
// `sortComparer: (a, b) => a.ts - b.ts` produces (no ties). Dropping the
// comparer makes addOne/addMany O(1)/O(k) instead of re-sorting every ids
// array on each insert.
const tunedMessagesAdapter = createEntityAdapter<Message>()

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
          tunedMessagesAdapter.addOne(state.byChannel[action.payload.channelId], action.payload)
        })
        .addCase(historyLoaded, (state, action) => {
          tunedMessagesAdapter.addMany(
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

