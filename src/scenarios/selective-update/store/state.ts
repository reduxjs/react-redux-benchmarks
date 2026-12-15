import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'

// One store per dashboard field. The Redux version keeps them in one slice
// and relies on per-field selectors; here a component subscribes only to the
// field it reads, so an update notifies exactly that field's readers.
export const activeUsers = createStore(1420)
export const totalRevenue = createStore(58293.47)
export const errorCount = createStore(12)
export const requestsPerSecond = createStore(3850)
export const uptime = createStore(99.97)
export const latestAlert = createStore({
  id: 1,
  message: 'High memory usage',
  severity: 'warning',
})
export const systemStatus = createStore({ cpu: 62, memory: 78, disk: 45 })
export const topEndpoint = createStore({
  path: '/api/users',
  hits: 24500,
  avgLatency: 42,
})
export const recentEvents = createStore([
  { id: 1, type: 'deploy', timestamp: 1700000000 },
  { id: 2, type: 'alert', timestamp: 1700000100 },
  { id: 3, type: 'scale', timestamp: 1700000200 },
])
export const activeRegions = createStore([
  'us-east-1',
  'eu-west-1',
  'ap-southeast-1',
])

// Mirrors for read-modify-write outside render; store.update replaces the
// value, so each writer keeps the last value it wrote.
let revenue = 58293.47
let errors = 12
let up = 99.97
let status = { cpu: 62, memory: 78, disk: 45 }
let endpoint = { path: '/api/users', hits: 24500, avgLatency: 42 }
let events = [
  { id: 1, type: 'deploy', timestamp: 1700000000 },
  { id: 2, type: 'alert', timestamp: 1700000100 },
  { id: 3, type: 'scale', timestamp: 1700000200 },
]
let regions = ['us-east-1', 'eu-west-1', 'ap-southeast-1']

export const allActions = [
  () => timed('updateActiveUsers', () =>
    activeUsers.update(Math.floor(Math.random() * 1000))),
  () => timed('updateRevenue', () =>
    totalRevenue.update((revenue += Math.random() * 100))),
  () => timed('updateErrorCount', () => errorCount.update(++errors)),
  () => timed('updateRps', () =>
    requestsPerSecond.update(Math.floor(Math.random() * 5000))),
  () => timed('updateUptime', () => uptime.update((up += 1))),
  () => timed('updateLatestAlert', () =>
    latestAlert.update({
      id: Date.now(),
      message: `Alert ${Date.now()}`,
      severity: 'warning',
    })),
  () => timed('updateSystemStatus', () =>
    systemStatus.update((status = { ...status, cpu: Math.random() * 100 }))),
  () => timed('updateTopEndpoint', () =>
    topEndpoint.update((endpoint = { ...endpoint, hits: endpoint.hits + 1 }))),
  () => timed('pushEvent', () => {
    const next = [
      ...events,
      { id: Date.now(), type: 'event', timestamp: Date.now() },
    ]
    if (next.length > 50) next.shift()
    recentEvents.update((events = next))
  }),
  () => timed('toggleRegion', () => {
    const all = ['us-east', 'us-west', 'eu-west', 'eu-east', 'ap-south']
    const r = all[Math.floor(Math.random() * all.length)]
    regions = regions.includes(r)
      ? regions.filter((x) => x !== r)
      : [...regions, r]
    activeRegions.update(regions)
  }),
]
