import seedrandom from 'seedrandom'
// @ts-ignore no types for the scheduler package
import { unstable_IdlePriority, unstable_scheduleCallback } from 'scheduler'

import '../../../common/store-harness'
import {
  finishInteraction,
  setCommitWaiter,
  startInteraction,
} from '../../../common/interaction-timing'
import type { ChatConfig } from '../config'
import type { InitialData, Message, Presence } from '../state'

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// store-harness waits for the next Profiler commit before closing a sample.
// That stalls for its 2s timeout when an update has no readers, which is
// common here: a presence change for a user who isn't in the open channel
// renders nothing in the base UI (in Redux every selector re-runs and bails
// out). Instead wait until the scheduler is idle. React schedules the
// transition render at normal priority, and its continuation and passive
// effects run before an idle-priority task. So this resolves once React has
// finished all the work the update caused, or immediately if there was none.
setCommitWaiter(
  () =>
    new Promise<boolean>((resolve) =>
      unstable_scheduleCallback(unstable_IdlePriority, () => resolve(true)),
    ),
)

export interface DriverActions {
  messageReceived(message: Message, isCurrent: boolean, mention?: boolean): void
  presenceChanged(userId: number, presence: Presence): void
}

// Same as ../driver.ts, with dispatches replaced by store actions. The RNG
// seed and call order are unchanged, so both versions replay the same
// messages and presence changes.
export function createChatDriver(
  config: ChatConfig,
  initial: InitialData,
  actions: DriverActions,
) {
  const rng = seedrandom('chat-driver')
  const int = (n: number) => Math.floor(rng() * n)
  let nextMessageId = initial.nextMessageId
  let ts = initial.nextTs

  const newMessage = (channelId: number): Message => {
    const members = initial.channels.entities[channelId]!.memberIds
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

  async function step(name: string, dispatch: () => void) {
    startInteraction(name)
    dispatch()
    return finishInteraction()
  }

  async function measure(name: string, dispatch: () => void) {
    await step(name, dispatch)
    await sleep(config.gapMs)
  }

  async function backgroundMessages(currentChannelId: number, mentionRate = 0) {
    for (let i = 0; i < config.backgroundMessagesPerCycle; i++) {
      let channelId = int(config.channels)
      if (channelId === currentChannelId) {
        channelId = (channelId + 1) % config.channels
      }
      const mention = mentionRate > 0 && rng() < mentionRate
      await measure(
        mention ? 'message:background:mention' : 'message:background',
        () => actions.messageReceived(newMessage(channelId), false, mention),
      )
    }
  }

  async function presenceChange() {
    const userId = int(config.users)
    const presence: Presence = (['online', 'away', 'offline'] as const)[int(3)]
    await measure('presence', () => actions.presenceChanged(userId, presence))
  }

  return { rng, int, newMessage, step, measure, backgroundMessages, presenceChange }
}
