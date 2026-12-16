import { unstable_createStore } from 'react'
import { timed } from '../../../common/store-harness'
import type {
  Channel,
  InitialData,
  Message,
  Presence,
  User,
} from '../state'

// Typed as a Usable so use(store) type-checks; at runtime it's a React store.
export type Store<T> = PromiseLike<T> & { update(value: T): void }
const createStore = unstable_createStore as <T>(value: T) => Store<T>

// The chat state split into stores at the granularity the components read:
//
// - static data (channel info, users, self id) in one store each; nothing in
//   the driver updates them
// - per channel: its message list, last message time, unread count, and
//   whether it is the open channel (so a switch touches two sidebar rows,
//   like the Redux rows' `currentChannelId === id` selector)
// - per user: presence
// - the open channel id and the total unread count
//
// Messages are immutable once added, so a channel's list is an array of
// message objects and rows receive the message as a prop.
export interface Chat {
  channelIds: number[]
  channelInfo: Store<Record<number, Channel>>
  users: Store<Record<number, User>>
  selfUserId: Store<number>
  currentChannelId: Store<number>
  totalUnread: Store<number>
  messages: Store<Message[]>[]
  lastMessageAt: Store<number>[]
  unread: Store<number>[]
  isCurrent: Store<boolean>[]
  presence: Store<Presence>[]
}

export let chat: Chat

// Hooks for scenario variants, run inside the same timed() call as the base
// update so one logical action counts as one dispatch.
export interface ChatExtensionHooks {
  channelSelected?(channelId: number): void
  messageReceived?(message: Message, isCurrent: boolean, mention: boolean): void
  presenceChanged?(userId: number, presence: Presence): void
}

export type ChatActions = ReturnType<typeof initChat>

export function initChat(initial: InitialData, hooks: ChatExtensionHooks = {}) {
  const channelIds = initial.channels.ids as number[]
  const users = initial.users.entities as Record<number, User>

  // Writer-side mirrors: store.update replaces the value, and there is no
  // getState(), so the writer keeps the values it last wrote.
  let current = initial.ui.currentChannelId
  let total = 0
  const messages: Message[][] = []
  const lastMessageAt: number[] = []
  const unread: number[] = []
  const presence: Presence[] = []

  for (const id of channelIds) {
    const byChannel = initial.messages.byChannel[id]
    messages[id] = byChannel.ids.map((mid) => byChannel.entities[mid]!)
    lastMessageAt[id] = initial.channels.entities[id]!.lastMessageAt
    unread[id] = initial.unread[id]
    total += unread[id]
  }
  for (const id of Object.keys(users)) {
    presence[Number(id)] = initial.presence[Number(id)]
  }

  chat = {
    channelIds,
    channelInfo: createStore(initial.channels.entities as Record<number, Channel>),
    users: createStore(users),
    selfUserId: createStore(initial.ui.selfUserId),
    currentChannelId: createStore(current),
    totalUnread: createStore(total),
    messages: channelIds.map((id) => createStore(messages[id])),
    lastMessageAt: channelIds.map((id) => createStore(lastMessageAt[id])),
    unread: channelIds.map((id) => createStore(unread[id])),
    isCurrent: channelIds.map((id) => createStore(id === current)),
    presence: presence.map((p) => createStore(p)),
  }

  function setUnread(channelId: number, value: number) {
    if (unread[channelId] === value) return
    total += value - unread[channelId]
    unread[channelId] = value
    chat.unread[channelId].update(value)
    chat.totalUnread.update(total)
  }

  // Messages arrive in timestamp order in every scenario; sort only if not.
  function appendMessages(channelId: number, added: Message[]) {
    if (added.length === 0) return
    const list = messages[channelId].concat(added)
    for (let i = list.length - added.length; i < list.length; i++) {
      if (i > 0 && list[i].ts < list[i - 1].ts) {
        list.sort((a, b) => a.ts - b.ts)
        break
      }
    }
    messages[channelId] = list
    chat.messages[channelId].update(list)
    const last = added[added.length - 1].ts
    if (last > lastMessageAt[channelId]) {
      lastMessageAt[channelId] = last
      chat.lastMessageAt[channelId].update(last)
    }
  }

  return {
    channelSelected(channelId: number) {
      timed('chat/channelSelected', () => {
        if (channelId !== current) {
          chat.isCurrent[current].update(false)
          chat.isCurrent[channelId].update(true)
          current = channelId
          chat.currentChannelId.update(channelId)
        }
        setUnread(channelId, 0)
        hooks.channelSelected?.(channelId)
      })
    },
    messageReceived(message: Message, isCurrent: boolean, mention = false) {
      timed('chat/messageReceived', () => {
        appendMessages(message.channelId, [message])
        // Same as the Redux channels reducer: lastMessageAt follows the
        // received message even if it is older.
        if (lastMessageAt[message.channelId] !== message.ts) {
          lastMessageAt[message.channelId] = message.ts
          chat.lastMessageAt[message.channelId].update(message.ts)
        }
        if (!isCurrent) setUnread(message.channelId, unread[message.channelId] + 1)
        hooks.messageReceived?.(message, isCurrent, mention)
      })
    },
    historyLoaded(channelId: number, page: Message[]) {
      timed('chat/historyLoaded', () => appendMessages(channelId, page))
    },
    presenceChanged(userId: number, value: Presence) {
      timed('chat/presenceChanged', () => {
        if (presence[userId] === value) return
        presence[userId] = value
        chat.presence[userId].update(value)
        hooks.presenceChanged?.(userId, value)
      })
    },
  }
}
