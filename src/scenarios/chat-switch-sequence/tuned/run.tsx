import React, { useLayoutEffect } from 'react'

import { renderApp } from '../../../common'
import { recordInteraction } from '../../../common/interaction-timing'
import { ChatApp, type ChatExtensions } from '../../chat-channel-switch/tuned/components'
import { defaultConfig, type ChatConfig } from '../../chat-channel-switch/config'
import {
  createChatDriver,
  createChatStore,
  sleep,
} from '../../chat-channel-switch/tuned/driver'
import {
  channelSelected,
  generateInitialState,
  historyLoaded,
  messageReceived,
} from '../../chat-channel-switch/state'
import { UnreadMark } from './components'
import { channelMarkedRead, createSequenceReducers } from '../state'

export interface SequenceConfig extends ChatConfig {
  // Messages in the history page loaded right after each switch.
  historyBatchSize: number
}

export const defaultSequenceConfig: SequenceConfig = {
  ...defaultConfig,
  historyBatchSize: 50,
}

const extensions: ChatExtensions = { MessageDecoration: UnreadMark }

// A channel switch as a perf runner would see it: select the channel, load a
// page of history into it, then mark it read. The three dispatches run back
// to back (each waits only for React to render and run effects) and are
// reported both per step and as one `seq:total` window.
export function runSwitchSequenceScenario(
  overrides: Partial<SequenceConfig> = {},
) {
  const config = { ...defaultSequenceConfig, ...overrides }
  const initial = generateInitialState(config)
  const store = createChatStore(initial, createSequenceReducers(initial))
  const driver = createChatDriver(config, initial, store as any)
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
      await driver.step(`seq:switch:${visit}`, () =>
        store.dispatch(channelSelected(target)),
      )
      await driver.step('seq:history', () =>
        store.dispatch(historyLoaded({ channelId: target, messages: history })),
      )
      await driver.step('seq:markRead', () =>
        store.dispatch(channelMarkedRead({ channelId: target, ts: lastTs })),
      )
      recordInteraction(`seq:total:${visit}`, performance.now() - start)
      await sleep(config.gapMs)

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await driver.measure(
          i === 0 ? 'message:current:1st' : 'message:current:later',
          () => store.dispatch(messageReceived(driver.newMessage(target), true)),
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

  // @ts-ignore
  renderApp(RootApp, store)
}
