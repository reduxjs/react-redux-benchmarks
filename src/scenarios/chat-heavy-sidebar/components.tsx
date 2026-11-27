import React from 'react'
import { shallowEqual, useSelector } from 'react-redux'
import { channelSelectors, selectTotalUnread } from '../chat-channel-switch/state'
import { selectChannelRowView, type HeavySidebarState } from './state'

const HeavyChannelRow = React.memo(function HeavyChannelRow({
  id,
}: {
  id: number
}) {
  const view = useSelector(
    (state: HeavySidebarState) => selectChannelRowView(state, id),
    shallowEqual,
  )
  const isCurrent = useSelector(
    (state: HeavySidebarState) => state.ui.currentChannelId === id,
  )
  return (
    <li className={isCurrent ? 'current' : undefined} title={view.topic}>
      # {view.name}
      {view.unread > 0 && <span className="badge">{view.unread}</span>}
      {view.mentionCount > 0 && <span className="mention">@{view.mentionCount}</span>}
      <small>
        {view.onlineCount}/{view.memberCount} online · {view.preview}
      </small>
      <time>{new Date(view.lastMessageAt).toISOString().slice(11, 16)}</time>
    </li>
  )
})

export function HeavySidebar() {
  const open = useSelector((state: HeavySidebarState) => state.layout.sidebarOpen)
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
