import React, { use, useLayoutEffect } from 'react'
import { markCommit } from '../../../common/interaction-timing'
import type { Message as MessageData, Presence, Reaction } from '../state'
import { chat } from './chat'

function ChannelRow({ id }: { id: number }) {
  const name = use(chat.channelInfo)[id].name
  const unread = use(chat.unread[id])
  const isCurrent = use(chat.isCurrent[id])
  return (
    <li className={isCurrent ? 'current' : undefined}>
      # {name}
      {unread > 0 && <span className="badge">{unread}</span>}
    </li>
  )
}

function Sidebar() {
  const totalUnread = use(chat.totalUnread)
  return (
    <nav>
      <h2>Channels ({totalUnread} unread)</h2>
      <ul>
        {chat.channelIds.map((id) => (
          <ChannelRow key={id} id={id} />
        ))}
      </ul>
    </nav>
  )
}

function Header() {
  const channel = use(chat.channelInfo)[use(chat.currentChannelId)]
  let online = 0
  for (const userId of channel.memberIds) {
    if (use(chat.presence[userId]) === 'online') online++
  }
  return (
    <header>
      <h1># {channel?.name}</h1>
      <p>{channel?.topic}</p>
      <span>
        {channel?.memberIds.length} members, {online} online
      </span>
    </header>
  )
}

function Reactions({ reactions }: { reactions: Reaction[] }) {
  const selfUserId = use(chat.selfUserId)
  if (reactions.length === 0) return null
  return (
    <div className="reactions">
      {reactions.map((r) => (
        <span
          key={r.emoji}
          className={r.userIds.includes(selfUserId) ? 'mine' : undefined}
        >
          {r.emoji} {r.userIds.length}
        </span>
      ))}
    </div>
  )
}

export type MessageDecoration = React.ComponentType<{
  channelId: number
  message: MessageData
}>

export interface ChatExtensions {
  MessageDecoration?: MessageDecoration
  Sidebar?: React.ComponentType
}

function Message({
  channelId,
  message,
  prevAuthorId,
  Decoration,
}: {
  channelId: number
  message: MessageData
  prevAuthorId: number | undefined
  Decoration?: MessageDecoration
}) {
  // A grouped message shows no author line, so it reads neither the user
  // nor their presence, and a presence change doesn't re-render it.
  let authorLine = null
  if (prevAuthorId !== message.authorId) {
    const author = use(chat.users)[message.authorId]
    const presence = use(chat.presence[message.authorId])
    authorLine = (
      <div className="author" style={{ color: author.avatarColor }}>
        {author.name} <small>{author.title}</small>{' '}
        <i className={presence}>●</i>
      </div>
    )
  }
  return (
    <article>
      {authorLine}
      <p>
        {message.text}
        {message.editedAt !== null && <small> (edited)</small>}
      </p>
      <time>{new Date(message.ts).toISOString().slice(11, 16)}</time>
      {message.threadCount > 0 && <a>{message.threadCount} replies</a>}
      <Reactions reactions={message.reactions} />
      {Decoration && <Decoration channelId={channelId} message={message} />}
    </article>
  )
}

function MessageList({
  channelId,
  Decoration,
}: {
  channelId: number
  Decoration?: MessageDecoration
}) {
  const messages = use(chat.messages[channelId])
  return (
    <section>
      {messages.map((message, i) => (
        <Message
          key={message.id}
          channelId={channelId}
          message={message}
          prevAuthorId={messages[i - 1]?.authorId}
          Decoration={Decoration}
        />
      ))}
    </section>
  )
}

function MemberRow({ userId }: { userId: number }) {
  const name = use(chat.users)[userId].name
  const presence = use(chat.presence[userId])
  return (
    <li>
      <i className={presence}>●</i> {name}
    </li>
  )
}

const presenceRank: Record<Presence, number> = { online: 0, away: 1, offline: 2 }

function MemberList() {
  const memberIds = use(chat.channelInfo)[use(chat.currentChannelId)].memberIds
  const rank: Record<number, number> = {}
  for (const userId of memberIds) {
    rank[userId] = presenceRank[use(chat.presence[userId])]
  }
  const ids = [...memberIds].sort((a, b) => rank[a] - rank[b] || a - b)
  return (
    <aside>
      <ul>
        {ids.map((id) => (
          <MemberRow key={id} userId={id} />
        ))}
      </ul>
    </aside>
  )
}

function CommitProbe() {
  const channelId = use(chat.currentChannelId)
  const latestTs = use(chat.lastMessageAt[channelId])
  useLayoutEffect(() => {
    markCommit()
  }, [channelId, latestTs])
  return null
}

export function ChatApp({
  keyListByChannel,
  extensions = {},
}: {
  keyListByChannel: boolean
  extensions?: ChatExtensions
}) {
  const channelId = use(chat.currentChannelId)
  const SidebarComponent = extensions.Sidebar ?? Sidebar
  return (
    <div className="chat">
      <SidebarComponent />
      <main>
        <Header />
        <MessageList
          key={keyListByChannel ? channelId : undefined}
          channelId={channelId}
          Decoration={extensions.MessageDecoration}
        />
      </main>
      <MemberList />
      <CommitProbe />
    </div>
  )
}
