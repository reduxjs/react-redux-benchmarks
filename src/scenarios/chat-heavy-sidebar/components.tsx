import React from 'react'
import { shallowEqual, useSelector } from 'react-redux'
import { channelSelectors, selectTotalUnread } from '../chat-channel-switch/state'
import {
  selectChannelRowView,
  selectMentionCount,
  type HeavySidebarState,
  type MentionCountMode,
} from './state'

function createHeavyChannelRow(mentionCounts: MentionCountMode) {
  const useMentionCount =
    mentionCounts === 'split'
      ? (id: number) =>
          useSelector((state: HeavySidebarState) => selectMentionCount(state, id))
      : () => null

  return React.memo(function HeavyChannelRow({ id }: { id: number }) {
    const view = useSelector(
      (state: HeavySidebarState) => selectChannelRowView(state, id, mentionCounts),
      shallowEqual,
    )
    const mentionCount = useMentionCount(id) ?? view.mentionCount
    const isCurrent = useSelector(
      (state: HeavySidebarState) => state.ui.currentChannelId === id,
    )
    return (
      <li className={isCurrent ? 'current' : undefined} title={view.topic}>
        # {view.name}
        {view.unread > 0 && <span className="badge">{view.unread}</span>}
        {mentionCount > 0 && <span className="mention">@{mentionCount}</span>}
        <small>
          {view.onlineCount}/{view.memberCount} online · {view.preview}
        </small>
        <time>{new Date(view.lastMessageAt).toISOString().slice(11, 16)}</time>
      </li>
    )
  })
}

export function createHeavySidebar(mentionCounts: MentionCountMode) {
  const HeavyChannelRow = createHeavyChannelRow(mentionCounts)
  return function HeavySidebar() {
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
}
