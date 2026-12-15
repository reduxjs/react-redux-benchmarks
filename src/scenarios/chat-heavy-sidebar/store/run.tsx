import React, { useLayoutEffect } from 'react'

import { renderApp, timed } from '../../../common/store-harness'
import { generateInitialState } from '../../chat-channel-switch/state'
import { initChat } from '../../chat-channel-switch/store/chat'
import {
  ChatApp,
  type ChatExtensions,
} from '../../chat-channel-switch/store/components'
import { createChatDriver, sleep } from '../../chat-channel-switch/store/driver'
import { defaultHeavySidebarConfig, type HeavySidebarConfig } from './config'
import { HeavySidebar, initHeavySidebar } from './sidebar'

// Store version of ../run.tsx.
export function runHeavySidebarScenario(
  overrides: Partial<HeavySidebarConfig> = {},
) {
  const config = { ...defaultHeavySidebarConfig, ...overrides }
  const extensions: ChatExtensions = {
    Sidebar: HeavySidebar,
  }
  const initial = generateInitialState(config)
  const sidebar = initHeavySidebar(
    initial,
    config.initialMentions,
    config.mentionCounts,
  )
  const actions = initChat(initial, sidebar)
  const sidebarToggled = (open: boolean) =>
    timed('chat/sidebarToggled', () => sidebar.sidebarToggled(open))
  const driver = createChatDriver(config, initial, actions)
  const visited = new Set<number>([0])

  async function drive() {
    await sleep(200)
    let cycle = 0
    for (;;) {
      cycle++
      const target = cycle % config.switchPool
      const visit = visited.has(target) ? 'revisit' : 'first'
      visited.add(target)

      await driver.measure(`switch:${visit}`, () => actions.channelSelected(target))

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await driver.measure(
          i === 0 ? 'message:current:1st' : 'message:current:later',
          () => actions.messageReceived(driver.newMessage(target), true),
        )
      }

      await driver.backgroundMessages(target, config.mentionRate)
      await driver.presenceChange()

      if (cycle % config.sidebarRemountEvery === 0) {
        await driver.measure('sidebar:hide', () => sidebarToggled(false))
        await driver.measure('sidebar:show', () => sidebarToggled(true))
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

  renderApp(RootApp)
}
