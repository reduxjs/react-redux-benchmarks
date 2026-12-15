import React, { use } from 'react'
import * as s from './state'

export function ActiveUsersDisplay() {
  return <div>Users: {use(s.activeUsers)}</div>
}

export function TotalRevenueDisplay() {
  return <div>{use(s.totalRevenue).toFixed(2)}</div>
}

export function ErrorCountDisplay() {
  return <div>{use(s.errorCount)}</div>
}

export function RequestsPerSecondDisplay() {
  return <div>{use(s.requestsPerSecond)}</div>
}

export function UptimeDisplay() {
  return <div>{use(s.uptime).toFixed(2)}%</div>
}

export function LatestAlertDisplay() {
  return <div>Alert: {use(s.latestAlert).message}</div>
}

export function SystemStatusDisplay() {
  return <div>CPU: {use(s.systemStatus).cpu.toFixed(1)}%</div>
}

export function TopEndpointDisplay() {
  const endpoint = use(s.topEndpoint)
  return (
    <div>
      {endpoint.path}: {endpoint.hits} hits ({endpoint.avgLatency}ms)
    </div>
  )
}

export function RecentEventsDisplay() {
  return <div>{use(s.recentEvents).length} events</div>
}

export function ActiveRegionsDisplay() {
  return <div>{use(s.activeRegions).join(', ')}</div>
}
