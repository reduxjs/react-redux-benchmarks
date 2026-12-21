/* eslint no-console: 0 */
'use strict'

import { performance } from 'perf_hooks'

import express from 'express'

import type { Browser } from 'playwright'
import { Server } from 'http'

export interface RenderResult {
  id: string
  phase: 'update' | 'mount'
  actualTime: number
  baseTime: number
  startTime: number
  commitTime: number
}

export interface DispatchStats {
  count: number
  nestedCount: number
  totalTime: number
  avgTime: number
  maxTime: number
  p95Time: number
}

export interface CDPMetricsDelta {
  ScriptDuration: number
  TaskDuration: number
  LayoutDuration: number
  RecalcStyleDuration: number
  LayoutCount: number
  RecalcStyleCount: number
  JSHeapUsedSize: number
}

// V8 CPU profile types (subset of the Chrome DevTools Protocol format)
export interface V8CpuProfile {
  nodes: V8ProfileNode[]
  startTime: number
  endTime: number
  samples?: number[]
  timeDeltas?: number[]
}

export interface V8ProfileNode {
  id: number
  callFrame: {
    functionName: string
    scriptId: string
    url: string
    lineNumber: number
    columnNumber: number
  }
  hitCount?: number
  children?: number[]
}

export interface InstrumentationStatsResult {
  reducerTime: number
  reducerCount: number
  notifyTime: number
  callbackCount: number
  selectorTime: number
  selectorCount: number
  equalityCheckTime: number
  equalityCheckCount: number
  reconcileTime: number
  reconcileCount: number
  signalSelectorTime: number
  signalSelectorCount: number
}

export interface PageStatsResult {
  cdpMetrics: CDPMetricsDelta
  dispatchStats: DispatchStats
  reactTimingEntries: RenderResult[]
  wallTime: number
  cpuProfile?: V8CpuProfile
  instrumentationStats?: InstrumentationStatsResult
  interactionStats?: Record<string, unknown>
  signalCounters?: Record<string, number>
  heapProfile?: unknown
}

const readSignalCounters = (): Record<string, number> | null => {
  const counters = (
    globalThis as { __REACT_REDUX_SIGNALS_COUNTERS__?: Record<string, number> }
  ).__REACT_REDUX_SIGNALS_COUNTERS__
  return counters ? { ...counters } : null
}

declare global {
  interface Window {
    getInteractionStats?: () => Record<string, unknown>
    getDispatchStats: () => DispatchStats
    renderResults: RenderResult[]
  }
}

const timeout = (ms: number) => new Promise((res) => setTimeout(res, ms))

export function runServer(port: number, sources: string): Promise<Server> {
  const app = express()

  // ISOLATE=1 (or a set COSTMODEL_INSTRUMENT) serves the page cross-origin
  // isolated, which gives performance.now() 5 µs resolution instead of 100 µs.
  const instrument = process.env.COSTMODEL_INSTRUMENT
  if (
    process.env.ISOLATE === '1' ||
    (instrument && instrument !== 'off' && instrument !== '0')
  ) {
    app.use((_req, res, next) => {
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp')
      next()
    })
  }
  app.use(express.static(sources))

  return new Promise((resolve, reject) => {
    // eslint-disable-line
    app.use((err) => {
      reject(err)
    })
    const server = app.listen(port, () => {
      resolve(server)
    })
  })
}

interface CDPMetricEntry {
  name: string
  value: number
}

function metricsToMap(
  metrics: CDPMetricEntry[]
): Record<string, number> {
  const map: Record<string, number> = {}
  for (const m of metrics) {
    map[m.name] = m.value
  }
  return map
}

function computeMetricsDelta(
  before: Record<string, number>,
  after: Record<string, number>
): CDPMetricsDelta {
  return {
    ScriptDuration: after.ScriptDuration - before.ScriptDuration,
    TaskDuration: after.TaskDuration - before.TaskDuration,
    LayoutDuration: after.LayoutDuration - before.LayoutDuration,
    RecalcStyleDuration:
      after.RecalcStyleDuration - before.RecalcStyleDuration,
    LayoutCount: after.LayoutCount - before.LayoutCount,
    RecalcStyleCount: after.RecalcStyleCount - before.RecalcStyleCount,
    JSHeapUsedSize: after.JSHeapUsedSize - before.JSHeapUsedSize,
  }
}

export async function capturePageStats(
  browser: Browser,
  url: string,
  delay = 30000,
  enableProfiling = false,
  collectInstrumentation = false
): Promise<PageStatsResult> {
  const context = await browser.newContext({})
  const page = await context.newPage()

  // Set up CDP session for Performance metrics
  const cdp = await context.newCDPSession(page)
  await cdp.send('Performance.enable')

  // Optional V8 CPU profiling
  if (enableProfiling) {
    await cdp.send('Profiler.enable')
    // 100µs sampling (default is 1000µs) for usable line-level positionTicks
    await cdp.send('Profiler.setSamplingInterval', { interval: 100 })
    await cdp.send('Profiler.start')
  }

  const heapSampling = process.env.BENCH_HEAP_SAMPLING === '1'
  if (heapSampling) {
    await cdp.send('HeapProfiler.enable')
    await cdp.send('HeapProfiler.startSampling', {
      samplingInterval: 16384,
      includeObjectsCollectedByMajorGC: true,
      includeObjectsCollectedByMinorGC: true,
    })
  }

  await page.goto(url)

  // Snapshot CDP metrics before the measurement window
  const beforeResult = await cdp.send('Performance.getMetrics')
  const before = metricsToMap(beforeResult.metrics as CDPMetricEntry[])
  const countersBefore = await page.evaluate(readSignalCounters)

  const wallStart = performance.now()

  await timeout(delay)

  const wallEnd = performance.now()
  const wallTime = wallEnd - wallStart

  // Snapshot CDP metrics after the measurement window
  const afterResult = await cdp.send('Performance.getMetrics')
  const after = metricsToMap(afterResult.metrics as CDPMetricEntry[])

  const cdpMetrics = computeMetricsDelta(before, after)

  const countersAfter = await page.evaluate(readSignalCounters)
  let signalCounters: Record<string, number> | undefined
  if (countersBefore && countersAfter) {
    signalCounters = {}
    for (const key of Object.keys(countersAfter)) {
      signalCounters[key] = countersAfter[key] - (countersBefore[key] ?? 0)
    }
  }

  let heapProfile: unknown
  if (heapSampling) {
    const result = await cdp.send('HeapProfiler.stopSampling')
    heapProfile = result.profile
    await cdp.send('HeapProfiler.disable')
  }

  // Collect dispatch timing stats from the page
  const dispatchStats: DispatchStats = await page.evaluate(() => {
    return window.getDispatchStats()
  })

  // Collect React Profiler timing entries
  const reactTimingEntries: RenderResult[] = await page.evaluate(() => {
    return window.renderResults
  })

  // Stop V8 CPU profiling and collect profile
  let cpuProfile: V8CpuProfile | undefined
  if (enableProfiling) {
    const result = await cdp.send('Profiler.stop')
    cpuProfile = result.profile as unknown as V8CpuProfile
    await cdp.send('Profiler.disable')
  }

  // Collect instrumentation stats if available
  let instrumentationStats: InstrumentationStatsResult | undefined
  if (collectInstrumentation) {
    instrumentationStats = await page.evaluate(() => {
      if (typeof window.getInstrumentationStats === 'function') {
        return window.getInstrumentationStats()
      }
      return null
    }) ?? undefined
  }

  const interactionStats =
    (await page.evaluate(() =>
      typeof window.getInteractionStats === 'function'
        ? window.getInteractionStats()
        : null,
    )) ?? undefined

  await cdp.detach()
  await page.close()
  await context.close()

  return {
    cdpMetrics,
    dispatchStats,
    reactTimingEntries,
    wallTime,
    cpuProfile,
    instrumentationStats,
    interactionStats,
    signalCounters,
    heapProfile,
  }
}
