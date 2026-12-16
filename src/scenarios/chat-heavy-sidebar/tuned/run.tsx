import React, { useLayoutEffect } from 'react'

import { renderApp } from '../../../common'
import { ChatApp, type ChatExtensions } from '../../chat-channel-switch/components'
import {
  createChatDriver,
  sleep,
} from '../../chat-channel-switch/driver'
import {
  channelSelected,
  generateInitialState,
  messageReceived,
} from '../../chat-channel-switch/state'
import { defaultHeavySidebarConfig, type HeavySidebarConfig } from '../run'
import { sidebarToggled } from '../state'
import { HeavySidebar } from './components'
import { createTunedStore } from './state'

// Same driver as the stock heavy-sidebar scenario; only the sidebar and
// store differ (reducer-maintained per-channel aggregates, O(1) row reads).
export function runTunedHeavySidebarScenario(
  overrides: Partial<HeavySidebarConfig> = {},
) {
  const config = { ...defaultHeavySidebarConfig, ...overrides }
  const extensions: ChatExtensions = { Sidebar: HeavySidebar }
  const initial = generateInitialState(config)
  const store = createTunedStore(initial, config.initialMentions)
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
