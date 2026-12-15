import React, { useLayoutEffect, useMemo } from 'react'
import { useSelector } from 'react-redux'
import { markCommit } from '../../../common/interaction-timing'
import {
  channelSelectors,
  selectCurrentChannel,
  selectCurrentChannelId,
  selectOnlineMemberCount,
  selectSortedMemberIds,
  selectTotalUnread,
  userSelectors,
  type Message as MessageType,
  type RootState,
} from '../state'

const EMPTY_IDS: number[] = []

const ChannelRow = React.memo(function ChannelRow({ id }: { id: number }) {
  const name = useSelector(
    (state: RootState) => channelSelectors.selectById(state, id)?.name,
  )
  const unread = useSelector((state: RootState) => state.unread[id])
  const isCurrent = useSelector(
    (state: RootState) => state.ui.currentChannelId === id,
  )
  return (
    <li className={isCurrent ? 'current' : undefined}>
      # {name}
      {unread > 0 && <span className="badge">{unread}</span>}
    </li>
  )
})

function Sidebar() {
  const channelIds = useSelector(channelSelectors.selectIds)
  const totalUnread = useSelector(selectTotalUnread)
  return (
    <nav>
      <h2>Channels ({totalUnread} unread)</h2>
      <ul>
        {channelIds.map((id) => (
          <ChannelRow key={id} id={id} />
        ))}
      </ul>
    </nav>
  )
}

function Header() {
  const channel = useSelector(selectCurrentChannel)
  const online = useSelector(selectOnlineMemberCount)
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

const Reactions = React.memo(function Reactions({
  reactions,
}: {
  reactions: MessageType['reactions']
}) {
  const selfUserId = useSelector((state: RootState) => state.ui.selfUserId)
  const summary = useMemo(
    () =>
      reactions.map((r) => ({
        emoji: r.emoji,
        count: r.userIds.length,
        mine: r.userIds.includes(selfUserId),
      })),
    [reactions, selfUserId],
  )
  if (summary.length === 0) return null
  return (
    <div className="reactions">
      {summary.map((r) => (
        <span key={r.emoji} className={r.mine ? 'mine' : undefined}>
          {r.emoji} {r.count}
        </span>
      ))}
    </div>
  )
})

export type MessageDecoration = React.ComponentType<{
  channelId: number
  id: number
  ts: number
}>

export interface ChatExtensions {
  // Rendered inside every message row, for variants that add per-message
  // state (for example an unread marker).
  MessageDecoration?: MessageDecoration
  // Replaces the default channel sidebar.
  Sidebar?: React.ComponentType
}

// Author header: only mounted for ungrouped rows, and only it subscribes to
// the user and presence slices.
const AuthorLine = React.memo(function AuthorLine({
  authorId,
}: {
  authorId: number
}) {
  const author = useSelector((state: RootState) =>
    userSelectors.selectById(state, authorId),
  )
  const presence = useSelector((state: RootState) => state.presence[authorId])
  return (
    <div className="author" style={{ color: author.avatarColor }}>
      {author.name} <small>{author.title}</small> <i className={presence}>●</i>
    </div>
  )
})

const Message = React.memo(function Message({
  message,
  prevAuthorId,
  Decoration,
}: {
  message: MessageType
  prevAuthorId: number | undefined
  Decoration?: MessageDecoration
}) {
  const grouped = prevAuthorId === message.authorId
  return (
    <article>
      {!grouped && <AuthorLine authorId={message.authorId} />}
      <p>
        {message.text}
        {message.editedAt !== null && <small> (edited)</small>}
      </p>
      <time>{new Date(message.ts).toISOString().slice(11, 16)}</time>
      {message.threadCount > 0 && <a>{message.threadCount} replies</a>}
      <Reactions reactions={message.reactions} />
      {Decoration && (
        <Decoration
          channelId={message.channelId}
          id={message.id}
          ts={message.ts}
        />
      )}
    </article>
  )
})

function MessageList({
  channelId,
  Decoration,
}: {
  channelId: number
  Decoration?: MessageDecoration
}) {
  // The list owns the channel's entity state and hands each row its message
  // and the previous author as props; unchanged rows bail out via memo.
  const messages = useSelector(
    (state: RootState) => state.messages.byChannel[channelId],
  )
  const ids = messages?.ids ?? EMPTY_IDS
  return (
    <section>
      {ids.map((id, i) => (
        <Message
          key={id}
          message={messages.entities[id]}
          prevAuthorId={
            i === 0 ? undefined : messages.entities[ids[i - 1]]?.authorId
          }
          Decoration={Decoration}
        />
      ))}
    </section>
  )
}

const MemberRow = React.memo(function MemberRow({ userId }: { userId: number }) {
  const name = useSelector(
    (state: RootState) => state.users.entities[userId].name,
  )
  const presence = useSelector((state: RootState) => state.presence[userId])
  return (
    <li>
      <i className={presence}>●</i> {name}
    </li>
  )
})

function MemberList() {
  const ids = useSelector(selectSortedMemberIds)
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
  const channelId = useSelector(selectCurrentChannelId)
  const latestTs = useSelector(
    (state: RootState) =>
      channelSelectors.selectById(state, channelId)?.lastMessageAt,
  )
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
  const channelId = useSelector(selectCurrentChannelId)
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
