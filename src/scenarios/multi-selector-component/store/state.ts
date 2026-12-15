import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUM_DATA_ITEMS } from '../constants'

// The Redux slices split into stores at the granularity the card reads.
// A card selects auth.role but not auth.loginCount, notifications.unreadCount
// but not totalCount, one data item, and ui.sidebarOpen/activeTab but not
// scrollPosition. Each of those is its own store, so the 80% of dispatches
// that change only unread fields notify nobody, exactly as the selectors
// arrange in the Redux version.

// auth
export const role = createStore<'admin' | 'user' | 'guest'>('user')
export const loginCount = createStore(0)
let loginCountValue = 0

// preferences (no reader)
let preferencesValue = {
  theme: 'dark' as 'light' | 'dark',
  language: 'en',
  pageSize: 25,
  updatedAt: Date.now(),
}
export const preferences = createStore(preferencesValue)

// notifications
export const unreadCount = createStore(0)
export const totalCount = createStore(0)
let unreadValue = 0
let totalValue = 0

// data: one store per item
interface DataItem {
  id: number
  value: number
  label: string
}
const itemValues: DataItem[] = []
for (let i = 0; i < NUM_DATA_ITEMS; i++) {
  itemValues.push({
    id: i,
    value: Math.floor(Math.random() * 1000),
    label: `Item ${i}`,
  })
}
export const items = itemValues.map((item) => createStore(item))
export const lastUpdated = createStore(Date.now())

// ui
export const sidebarOpen = createStore(true)
export const activeTab = createStore('dashboard')
export const scrollPosition = createStore(0)

export function incrementLoginCount() {
  timed('auth/incrementLoginCount', () => loginCount.update(++loginCountValue))
}

export function touch() {
  timed('preferences/touch', () => {
    preferencesValue = { ...preferencesValue, updatedAt: Date.now() }
    preferences.update(preferencesValue)
  })
}

export function incrementUnread() {
  timed('notifications/incrementUnread', () => {
    unreadCount.update(++unreadValue)
    totalCount.update(++totalValue)
  })
}

export function updateRandomItem(id: number) {
  timed('data/updateRandomItem', () => {
    if (itemValues[id]) {
      itemValues[id] = { ...itemValues[id], value: Math.floor(Math.random() * 1000) }
      items[id].update(itemValues[id])
      lastUpdated.update(Date.now())
    }
  })
}

export function updateScrollPosition() {
  timed('ui/updateScrollPosition', () =>
    scrollPosition.update(Math.floor(Math.random() * 10000)),
  )
}
