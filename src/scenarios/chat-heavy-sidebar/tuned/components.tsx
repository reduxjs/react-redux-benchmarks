import React, { useMemo } from 'react'
import { useSelector } from 'react-redux'
import { channelSelectors, selectTotalUnread } from '../../chat-channel-switch/state'
import type { TunedState } from './state'

// Rows select O(1) values: the channel entity, its unread badge and the
// reducer-maintained online and mention counts.
const HeavyChannelRow = React.memo(function HeavyChannelRow({ id }: { id: number }) {
  const channel = useSelector(
    (state: TunedState) => state.channels.entities[id],
  )
  const usersById = useSelector((state: TunedState) => state.users.entities)
  const unread = useSelector((state: TunedState) => state.unread[id])
  const mentionCount = useSelector(
    (state: TunedState) => state.derived.mentionCounts[id] ?? 0,
  )
  const onlineCount = useSelector(
    (state: TunedState) => state.derived.onlineCounts[id],
  )
  const isCurrent = useSelector(
    (state: TunedState) => state.ui.currentChannelId === id,
  )
  const preview = useMemo(
    () =>
      channel.memberIds
        .slice(0, 3)
        .map((userId) => usersById[userId].name)
        .join(', '),
    [channel.memberIds, usersById],
  )
  return (
    <li className={isCurrent ? 'current' : undefined} title={channel.topic}>
      # {channel.name}
      {unread > 0 && <span className="badge">{unread}</span>}
      {mentionCount > 0 && <span className="mention">@{mentionCount}</span>}
      <small>
        {onlineCount}/{channel.memberIds.length} online · {preview}
      </small>
      <time>{new Date(channel.lastMessageAt).toISOString().slice(11, 16)}</time>
    </li>
  )
})

export function HeavySidebar() {
  const open = useSelector((state: TunedState) => state.layout.sidebarOpen)
  const channelIds = useSelector(channelSelectors.selectIds)
  const totalUnread = useSelector(selectTotalUnread)
  return (
    <nav>
      <h2>Channels ({totalUnread} unread)</h2>
      {open && (
        <ul>
          {channelIds.map((id) => (
            <HeavyChannelRow key={id} id={id} />
          ))}
        </ul>
      )}
    </nav>
  )
}
