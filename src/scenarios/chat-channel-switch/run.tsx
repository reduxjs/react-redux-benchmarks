import React, { useLayoutEffect } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import seedrandom from 'seedrandom'

import { renderApp } from '../../common'
import { dispatchTimingMiddleware } from '../../common/dispatch-timing'
import {
  finishInteraction,
  startInteraction,
} from '../../common/interaction-timing'
import { ChatApp } from './components'
import { defaultConfig, type ChatConfig } from './config'
import {
  channelSelected,
  createRootReducer,
  generateInitialState,
  messageReceived,
  presenceChanged,
  type Presence,
} from './state'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function runChatScenario(overrides: Partial<ChatConfig> = {}) {
  const config = { ...defaultConfig, ...overrides }
  const initial = generateInitialState(config)
  const store = configureStore({
    reducer: createRootReducer(initial),
    middleware: (gdm) =>
      gdm({ immutabilityCheck: false, serializableCheck: false }).concat(
        dispatchTimingMiddleware,
      ),
  })

  const rng = seedrandom('chat-driver')
  const int = (n: number) => Math.floor(rng() * n)
  let nextMessageId = initial.nextMessageId
  let ts = initial.nextTs
  const visited = new Set<number>([0])

  const newMessage = (channelId: number) => {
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

  async function measure(name: string, dispatch: () => void) {
    startInteraction(name)
    dispatch()
    await finishInteraction()
    await sleep(config.gapMs)
  }

  async function drive() {
    await sleep(200)
    let next = 1
    for (let switches = 0; switches < config.maxSwitches; switches++) {
      const target = next % config.switchPool
      next++
      const firstVisit = !visited.has(target)
      visited.add(target)
      await measure(firstVisit ? 'switch:first' : 'switch:revisit', () =>
        store.dispatch(channelSelected(target)),
      )

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await measure(i === 0 ? 'message:current:1st' : 'message:current:later', () =>
          store.dispatch(messageReceived(newMessage(target), true)),
        )
      }

      for (let i = 0; i < config.backgroundMessagesPerCycle; i++) {
        let channelId = int(config.channels)
        if (channelId === target) channelId = (channelId + 1) % config.channels
        await measure('message:background', () =>
          store.dispatch(messageReceived(newMessage(channelId), false)),
        )
      }

      for (let i = 0; i < config.presencePerCycle; i++) {
        const userId = int(config.users)
        const presence: Presence = (['online', 'away', 'offline'] as const)[
          int(3)
        ]
        await measure('presence', () =>
          store.dispatch(presenceChanged({ userId, presence })),
        )
      }
    }
  }

  const RootApp = () => {
    useLayoutEffect(() => {
      drive()
    }, [])
    return <ChatApp keyListByChannel={config.keyListByChannel} />
  }

  // @ts-ignore
  renderApp(RootApp, store)
}
