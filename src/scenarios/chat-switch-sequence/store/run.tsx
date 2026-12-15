import React, { use, useLayoutEffect, unstable_createStore } from 'react'

import { renderApp, timed } from '../../../common/store-harness'
import { recordInteraction } from '../../../common/interaction-timing'
import { defaultConfig, type ChatConfig } from '../../chat-channel-switch/config'
import { generateInitialState, type Message } from '../../chat-channel-switch/state'
import { initChat, type Store } from '../../chat-channel-switch/store/chat'
import {
  ChatApp,
  type ChatExtensions,
} from '../../chat-channel-switch/store/components'
import { createChatDriver, sleep } from '../../chat-channel-switch/store/driver'

const createStore = unstable_createStore as <T>(value: T) => Store<T>

export interface SequenceConfig extends ChatConfig {
  historyBatchSize: number
}

export const defaultSequenceConfig: SequenceConfig = {
  ...defaultConfig,
  historyBatchSize: 50,
}

// Last-read timestamp, one store per channel.
let readMarkers: Store<number>[] = []

function UnreadMark({ channelId, message }: { channelId: number; message: Message }) {
  const unread = message.ts > use(readMarkers[channelId])
  return unread ? <span className="unread">new</span> : null
}

const extensions: ChatExtensions = { MessageDecoration: UnreadMark }

// Store version of ../run.tsx: select, load a history page, mark read.
export function runSwitchSequenceScenario(
  overrides: Partial<SequenceConfig> = {},
) {
  const config = { ...defaultSequenceConfig, ...overrides }
  const initial = generateInitialState(config)
  const actions = initChat(initial)
  readMarkers = (initial.channels.ids as number[]).map((id) =>
    createStore(initial.channels.entities[id]!.lastMessageAt),
  )
  const channelMarkedRead = (channelId: number, ts: number) =>
    timed('chat/channelMarkedRead', () => readMarkers[channelId].update(ts))
  const driver = createChatDriver(config, initial, actions)
  const visited = new Set<number>([0])

  async function drive() {
    await sleep(200)
    let next = 1
    for (;;) {
      const target = next % config.switchPool
      next++
      const visit = visited.has(target) ? 'revisit' : 'first'
      visited.add(target)

      const history = Array.from({ length: config.historyBatchSize }, () =>
        driver.newMessage(target),
      )
      const lastTs = history[history.length - 1]?.ts ?? 0

      const start = performance.now()
      await driver.step(`seq:switch:${visit}`, () => actions.channelSelected(target))
      await driver.step('seq:history', () => actions.historyLoaded(target, history))
      await driver.step('seq:markRead', () => channelMarkedRead(target, lastTs))
      recordInteraction(`seq:total:${visit}`, performance.now() - start)
      await sleep(config.gapMs)

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await driver.measure(
          i === 0 ? 'message:current:1st' : 'message:current:later',
          () => actions.messageReceived(driver.newMessage(target), true),
        )
      }

      await driver.backgroundMessages(target)
      await driver.presenceChange()
    }
  }

  const RootApp = () => {
    useLayoutEffect(() => {
      drive()
    }, [])
    return (
      <ChatApp keyListByChannel={config.keyListByChannel} extensions={extensions} />
    )
  }

  renderApp(RootApp)
}
