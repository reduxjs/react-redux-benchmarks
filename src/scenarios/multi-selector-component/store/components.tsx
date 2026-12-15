import React, { use } from 'react'
import * as s from './state'

export default function DashboardCard({ itemId }: { itemId: number }) {
  const role = use(s.role)
  const unreadCount = use(s.unreadCount)
  const item = use(s.items[itemId])
  const uiState = { sidebar: use(s.sidebarOpen), tab: use(s.activeTab) }
  return (
    <div>
      {role} | {unreadCount} | {item?.value} | {uiState.tab}
    </div>
  )
}
