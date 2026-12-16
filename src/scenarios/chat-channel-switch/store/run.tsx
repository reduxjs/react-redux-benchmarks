import React, { useLayoutEffect } from 'react'

import { renderApp } from '../../../common/store-harness'
import { defaultConfig, type ChatConfig } from '../config'
import { generateInitialState } from '../state'
import { initChat } from './chat'
import { ChatApp } from './components'
import { createChatDriver, sleep } from './driver'

export function runChatScenario(overrides: Partial<ChatConfig> = {}) {
  const config = { ...defaultConfig, ...overrides }
  const initial = generateInitialState(config)
  const actions = initChat(initial)
  const driver = createChatDriver(config, initial, actions)
  const visited = new Set<number>([0])

  async function drive() {
    await sleep(200)
    let next = 1
    for (let switches = 0; switches < config.maxSwitches; switches++) {
      const target = next % config.switchPool
      next++
      const firstVisit = !visited.has(target)
      visited.add(target)
      await driver.measure(firstVisit ? 'switch:first' : 'switch:revisit', () =>
        actions.channelSelected(target),
      )

      for (let i = 0; i < config.messagesAfterSwitch; i++) {
        await driver.measure(
          i === 0 ? 'message:current:1st' : 'message:current:later',
          () => actions.messageReceived(driver.newMessage(target), true),
        )
      }

      await driver.backgroundMessages(target)
      for (let i = 0; i < config.presencePerCycle; i++) {
        await driver.presenceChange()
      }
    }
  }

  const RootApp = () => {
    useLayoutEffect(() => {
      drive()
    }, [])
    return <ChatApp keyListByChannel={config.keyListByChannel} />
  }

  renderApp(RootApp)
}
