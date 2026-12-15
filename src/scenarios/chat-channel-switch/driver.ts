import { configureStore, type ReducersMapObject } from '@reduxjs/toolkit'
import seedrandom from 'seedrandom'

import { dispatchTimingMiddleware } from '../../common/dispatch-timing'
import {
  finishInteraction,
  startInteraction,
} from '../../common/interaction-timing'
import type { ChatConfig } from './config'
import {
  createRootReducer,
  messageReceived,
  presenceChanged,
  type InitialData,
  type Message,
  type Presence,
} from './state'

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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

export type ChatStore = ReturnType<typeof createChatStore>

// Shared driver pieces. The RNG is seeded once per scenario run, so every
// scenario that uses these helpers replays the same sequence.
export function createChatDriver(
  config: ChatConfig,
  initial: InitialData,
  store: ChatStore,
) {
  const rng = seedrandom('chat-driver')
  const int = (n: number) => Math.floor(rng() * n)
  let nextMessageId = initial.nextMessageId
  let ts = initial.nextTs

  const newMessage = (channelId: number): Message => {
    const members = initial.channels.entities[channelId].memberIds
    ts += 1000
    return {
      id: nextMessageId++,
      channelId,
      authorId: members[int(members.length)],
      text: `new message ${nextMessageId}`,
      ts,
      editedAt: null,
      threadCount: 0,
      reactions: [],
    }
  }

  // Dispatch and wait until React has rendered and run its effects.
  async function step(name: string, dispatch: () => void) {
    startInteraction(name)
    dispatch()
    return finishInteraction()
  }

  async function measure(name: string, dispatch: () => void) {
    await step(name, dispatch)
    await sleep(config.gapMs)
  }

  async function backgroundMessages(
    currentChannelId: number,
    mentionRate = 0,
  ) {
    for (let i = 0; i < config.backgroundMessagesPerCycle; i++) {
      let channelId = int(config.channels)
      if (channelId === currentChannelId) {
        channelId = (channelId + 1) % config.channels
      }
      const mention = mentionRate > 0 && rng() < mentionRate
      await measure(
        mention ? 'message:background:mention' : 'message:background',
        () => store.dispatch(messageReceived(newMessage(channelId), false, mention)),
      )
    }
  }

  async function presenceChange() {
    const userId = int(config.users)
    const presence: Presence = (['online', 'away', 'offline'] as const)[int(3)]
    await measure('presence', () =>
      store.dispatch(presenceChanged({ userId, presence })),
    )
  }

  return {
    rng,
    int,
    newMessage,
    step,
    measure,
    backgroundMessages,
    presenceChange,
  }
}
