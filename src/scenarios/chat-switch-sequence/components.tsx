import React from 'react'
import { useSelector } from 'react-redux'
import type { SequenceState } from './state'

export const UnreadMark = React.memo(function UnreadMark({
  channelId,
  id,
}: {
  channelId: number
  id: number
}) {
  const unread = useSelector(
    (state: SequenceState) =>
      state.messages.byChannel[channelId].entities[id].ts >
      state.readMarkers[channelId],
  )
  return unread ? <span className="unread">new</span> : null
})
