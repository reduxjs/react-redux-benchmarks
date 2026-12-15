import React, { use, unstable_createStore } from 'react'
import type { InitialData } from '../../chat-channel-switch/state'
import { chat, type Store } from '../../chat-channel-switch/store/chat'
import type { Mention, Mentions, MentionCountMode } from '../state'
import seedrandom from 'seedrandom'
import { createKeyedDerived, weakMemo } from '../../../common/store-helpers'
import type { Presence } from '../../chat-channel-switch/state'

const createStore = unstable_createStore as <T>(value: T) => Store<T>

const countMentions = weakMemo((mentions: Mentions) => {
  const counts: Record<number, number> = {}
  for (const mention of Object.values(mentions)) {
    counts[mention.channelId] = (counts[mention.channelId] ?? 0) + 1
  }
  return counts
})

export interface HeavySidebarStores {
  // Fixed per scenario; not state.
  mode: MentionCountMode
  sidebarOpen: Store<boolean>
  mentions: Store<Mentions>
  // Only maintained in 'split' mode.
  mentionCount: Store<number>[]
  // Online members per channel, derived from presence (see initHeavySidebar).
  onlineCount: ReturnType<typeof createKeyedDerived<number, number>>
  // Mention count per channel in 'enumerate' and 'memo' modes.
  derivedMentionCount: ReturnType<typeof createKeyedDerived<number, number>>
}

export let heavy: HeavySidebarStores

// Same initial mentions and the same seeded RNG as
// ../state.ts createHeavySidebarReducers. Returns the hooks that keep the
// mention stores in step with chat actions.
export function initHeavySidebar(
  initial: InitialData,
  initialMentions: number,
  mode: MentionCountMode,
) {
  const rng = seedrandom('chat-heavy-sidebar')
  const channelIds = initial.channels.ids as number[]
  let mentions: Mentions = {}
  for (let i = 0; i < initialMentions; i++) {
    const channelId = channelIds[Math.floor(rng() * channelIds.length)]
    if (channelId === initial.ui.currentChannelId) continue
    const messageIds = initial.messages.byChannel[channelId].ids
    const id = messageIds[Math.floor(rng() * messageIds.length)]
    mentions[id] = { id, channelId }
  }
  const counts: number[] = channelIds.map(() => 0)
  for (const m of Object.values(mentions)) counts[m.channelId]++

  // A row shows how many of its channel's members are online. Reading each
  // member's presence store in the row costs 40 subscriptions per row
  // (120,000 for the sidebar) and re-renders every row with that member on
  // any presence change. One derived store per channel replaces them: a
  // presence change recounts only the channels the user belongs to, and only
  // channels whose count changed re-render.
  const presence: Presence[] = []
  for (const [id, p] of Object.entries(initial.presence)) presence[Number(id)] = p as Presence
  const channelsOfUser: number[][] = []
  for (const id of channelIds) {
    for (const userId of initial.channels.entities[id]!.memberIds) {
      ;(channelsOfUser[userId] ??= []).push(id)
    }
  }
  const onlineCount = createKeyedDerived(channelIds, (channelId: number) => {
    let n = 0
    for (const userId of initial.channels.entities[channelId]!.memberIds) {
      if (presence[userId] === 'online') n++
    }
    return n
  })

  // 'enumerate' and 'memo': a derived mention count per channel, recomputed
  // for every channel on each mentions write. 'enumerate' walks the whole
  // mentions map per channel, unmemoized, like the Redux row selector;
  // 'memo' reads the shared weakMemo count map. Either way only channels
  // whose count changed notify their row.
  const derivedMentionCount = createKeyedDerived(channelIds, (channelId: number) => {
    if (mode === 'memo') return countMentions(mentions)[channelId] ?? 0
    let n = 0
    for (const mention of Object.values(mentions)) {
      if (mention.channelId === channelId) n++
    }
    return n
  })
  const mentionsWritten = () => {
    if (mode !== 'split') derivedMentionCount.refresh(channelIds)
  }

  heavy = {
    mode,
    onlineCount,
    derivedMentionCount,
    sidebarOpen: createStore(true),
    mentions: createStore(mentions),
    mentionCount: channelIds.map((id) => createStore(counts[id])),
  }

  const setCount = (channelId: number, value: number) => {
    if (mode !== 'split' || counts[channelId] === value) return
    counts[channelId] = value
    heavy.mentionCount[channelId].update(value)
  }

  return {
    channelSelected(channelId: number) {
      let next: Mentions | null = null
      for (const mention of Object.values(mentions)) {
        if (mention.channelId === channelId) {
          next ??= { ...mentions }
          delete next[mention.id]
        }
      }
      if (next) {
        mentions = next
        heavy.mentions.update(next)
        setCount(channelId, 0)
        mentionsWritten()
      }
    },
    messageReceived(message: { id: number; channelId: number }, isCurrent: boolean, mention: boolean) {
      if (!mention || isCurrent) return
      const { id, channelId } = message
      const existed = id in mentions
      mentions = { ...mentions, [id]: { id, channelId } as Mention }
      heavy.mentions.update(mentions)
      if (!existed) setCount(channelId, counts[channelId] + 1)
      mentionsWritten()
    },
    presenceChanged(userId: number, value: Presence) {
      presence[userId] = value
      onlineCount.refresh(channelsOfUser[userId] ?? [])
    },
    sidebarToggled(open: boolean) {
      heavy.sidebarOpen.update(open)
    },
  }
}

// The Redux rows run one inline selector that builds a view object and
// relies on shallowEqual. Here the row reads one store per value it shows:
//
// - online count: a derived store per channel (createKeyedDerived), updated
//   when a member's presence changes and the count actually moves
// - mention count: 'split' reads a per-channel count store the writer keeps,
//   like the Redux separate hook; 'enumerate' and 'memo' read a derived
//   store per channel that is recomputed for every channel on each mentions
//   write ('enumerate' by walking the whole map per channel, unmemoized;
//   'memo' from the shared weakMemo count map)
//
// The Redux selectors redo this derivation for all 3000 rows on every
// dispatch; here it runs only when its inputs are written, and only rows
// whose value changed re-render.
//
// Rows and the sidebar are top-level components, not built by a factory like
// the Redux ones: babel-plugin-react-compiler (compilationMode 'infer') only
// compiles top-level components, so a factory's components go unmemoized.
function HeavyChannelRow({ id }: { id: number }) {
  const mode = heavy.mode
  const channel = use(chat.channelInfo)[id]
  const users = use(chat.users)
  const onlineCount = use(heavy.onlineCount.get(id))
  const mentionCount =
    mode === 'split'
      ? use(heavy.mentionCount[id])
      : use(heavy.derivedMentionCount.get(id))
  const preview = channel.memberIds
    .slice(0, 3)
    .map((userId) => users[userId].name)
    .join(', ')
  const unread = use(chat.unread[id])
  const isCurrent = use(chat.isCurrent[id])
  const lastMessageAt = use(chat.lastMessageAt[id])
  return (
    <li className={isCurrent ? 'current' : undefined} title={channel.topic}>
      # {channel.name}
      {unread > 0 && <span className="badge">{unread}</span>}
      {mentionCount > 0 && <span className="mention">@{mentionCount}</span>}
      <small>
        {onlineCount}/{channel.memberIds.length} online · {preview}
      </small>
      <time>{new Date(lastMessageAt).toISOString().slice(11, 16)}</time>
    </li>
  )
}

export function HeavySidebar() {
  const open = use(heavy.sidebarOpen)
  const totalUnread = use(chat.totalUnread)
  return (
    <nav>
      <h2>Channels ({totalUnread} unread)</h2>
      {open && (
        <ul>
          {chat.channelIds.map((id) => (
            <HeavyChannelRow key={id} id={id} />
          ))}
        </ul>
      )}
    </nav>
  )
}
