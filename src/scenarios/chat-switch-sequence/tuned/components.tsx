import React from 'react'
import { useSelector } from 'react-redux'
import type { SequenceState } from '../state'

// Receives the message ts as a prop from the (tuned) row instead of looking
// the message up in the store; only the read marker is subscribed.
export const UnreadMark = React.memo(function UnreadMark({
  channelId,
  ts,
}: {
  channelId: number
  id: number
  ts: number
}) {
  const unread = useSelector(
    (state: SequenceState) => ts > state.readMarkers[channelId],
  )
  return unread ? <span className="unread">new</span> : null
})
