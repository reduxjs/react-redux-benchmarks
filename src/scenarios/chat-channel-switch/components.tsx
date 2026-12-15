import React, { useLayoutEffect, useMemo } from 'react'
import { useSelector } from 'react-redux'
import { markCommit } from '../../common/interaction-timing'
import {
  channelSelectors,
  makeSelectReactionSummary,
  selectCurrentChannel,
  selectCurrentChannelId,
  selectMessageIdsForChannel,
  selectOnlineMemberCount,
  selectSortedMemberIds,
  selectTotalUnread,
  userSelectors,
  type RootState,
} from './state'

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
  channelId,
  messageId,
}: {
  channelId: number
  messageId: number
}) {
  const selectSummary = useMemo(makeSelectReactionSummary, [])
  const summary = useSelector((state: RootState) =>
    selectSummary(state, channelId, messageId),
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
}>

export interface ChatExtensions {
  // Rendered inside every message row, for variants that add per-message
  // state (for example an unread marker).
  MessageDecoration?: MessageDecoration
  // Replaces the default channel sidebar.
  Sidebar?: React.ComponentType
}

const Message = React.memo(function Message({
  channelId,
  id,
  prevId,
  Decoration,
}: {
  channelId: number
  id: number
  prevId: number | undefined
  Decoration?: MessageDecoration
}) {
  const message = useSelector(
    (state: RootState) => state.messages.byChannel[channelId].entities[id],
  )
  const prevAuthorId = useSelector((state: RootState) =>
    prevId === undefined
      ? undefined
      : state.messages.byChannel[channelId].entities[prevId]?.authorId,
  )
  const author = useSelector((state: RootState) =>
    userSelectors.selectById(state, message.authorId),
  )
  const presence = useSelector(
    (state: RootState) => state.presence[message.authorId],
  )
  const grouped = prevAuthorId === message.authorId
  return (
    <article>
      {!grouped && (
        <div className="author" style={{ color: author.avatarColor }}>
          {author.name} <small>{author.title}</small>{' '}
          <i className={presence}>●</i>
        </div>
      )}
      <p>
        {message.text}
        {message.editedAt !== null && <small> (edited)</small>}
      </p>
      <time>{new Date(message.ts).toISOString().slice(11, 16)}</time>
      {message.threadCount > 0 && <a>{message.threadCount} replies</a>}
      <Reactions channelId={channelId} messageId={id} />
      {Decoration && <Decoration channelId={channelId} id={id} />}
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
  const ids = useSelector((state: RootState) =>
    selectMessageIdsForChannel(state, channelId),
  )
  return (
    <section>
      {ids.map((id, i) => (
        <Message
          key={id}
          channelId={channelId}
          id={id}
          prevId={ids[i - 1]}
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
