import React, { useLayoutEffect } from 'react'

import { renderApp } from '../../common'
import { ChatApp, type ChatExtensions } from '../chat-channel-switch/components'
import { defaultConfig, type ChatConfig } from '../chat-channel-switch/config'
import {
  createChatDriver,
  createChatStore,
  sleep,
} from '../chat-channel-switch/driver'
import {
  channelSelected,
  generateInitialState,
  messageReceived,
} from '../chat-channel-switch/state'
import { createHeavySidebar } from './components'
import {
  createHeavySidebarReducers,
  sidebarToggled,
  type MentionCountMode,
} from './state'

export interface HeavySidebarConfig extends ChatConfig {
  // Mentions present in the initial state, spread over random channels.
  initialMentions: number
  // Share of background messages that mention the current user.
  mentionRate: number
  // Hide and show the sidebar every this many switch cycles. Showing it
  // mounts every row, and each row runs its heavy selector on subscribe.
  sidebarRemountEvery: number
  // Where each row's mention count comes from (see selectChannelRowView).
  mentionCounts: MentionCountMode
}

export const defaultHeavySidebarConfig: HeavySidebarConfig = {
  ...defaultConfig,
  channels: 3000,
  minMessagesPerChannel: 10,
  maxMessagesPerChannel: 30,
  switchPool: 3000,
  initialMentions: 60,
  mentionRate: 0.3,
  sidebarRemountEvery: 4,
  mentionCounts: 'enumerate',
}

// A sidebar with thousands of rows, each with an inline selector that walks
// the channel's members and the whole mentions map and builds a new object
// compared with shallowEqual. The driver is the base chat loop plus a
// periodic sidebar hide and show.
export function runHeavySidebarScenario(
  overrides: Partial<HeavySidebarConfig> = {},
) {
  const config = { ...defaultHeavySidebarConfig, ...overrides }
  const extensions: ChatExtensions = {
    Sidebar: createHeavySidebar(config.mentionCounts),
  }
  const initial = generateInitialState(config)
  const store = createChatStore(
    initial,
    createHeavySidebarReducers(initial, config.initialMentions),
  )
  const driver = createChatDriver(config, initial, store)
  const visited = new Set<number>([0])

  async function drive() {
    await sleep(200)
    let cycle = 0
    for (;;) {
      cycle++
      const target = cycle % config.switchPool
      const visit = visited.has(target) ? 'revisit' : 'first'
      visited.add(target)

      await driver.measure(`switch:${visit}`, () =>
        store.dispatch(channelSelected(target)),
      )

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await driver.measure(
          i === 0 ? 'message:current:1st' : 'message:current:later',
          () => store.dispatch(messageReceived(driver.newMessage(target), true)),
        )
      }

      await driver.backgroundMessages(target, config.mentionRate)
      await driver.presenceChange()

      if (cycle % config.sidebarRemountEvery === 0) {
        await driver.measure('sidebar:hide', () =>
          store.dispatch(sidebarToggled(false)),
        )
        await driver.measure('sidebar:show', () =>
          store.dispatch(sidebarToggled(true)),
        )
      }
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
