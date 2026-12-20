import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import * as React from 'react'
import { counts, params, type Counts } from './params'
import { readSink } from './state'

export interface ArmController {
  element: React.ReactElement
  /** Applies one update. The driver wraps the call in flushSync. */
  update(idxs: Int32Array, tick: number): void
  /** Mechanism counts the arm can read from its library, if any. */
  libraryCounts?(): Record<string, number>
  /** Facts that show the intended code ran (library entry, API presence). */
  activation(): Record<string, unknown>
}

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Same seed → same changed-row lists in every arm. */
function planUpdates(total: number): Int32Array[] {
  const rand = mulberry32(params.seed)
  const perm = new Int32Array(params.n)
  for (let i = 0; i < params.n; i++) perm[i] = i
  const m = Math.min(params.m, params.n)
  const plan: Int32Array[] = []
  for (let d = 0; d < total; d++) {
    const idxs = new Int32Array(m)
    if (params.cluster === 1 || params.cluster === 3) {
      const gap = params.cluster === 3 ? Math.max(1, params.gap) : 1
      const span = (m - 1) * gap + 1
      const start = Math.floor(rand() * Math.max(1, params.n - span + 1))
      for (let j = 0; j < m; j++) idxs[j] = (start + j * gap) % params.n
      plan.push(idxs)
      continue
    }
    for (let j = 0; j < m; j++) {
      const k = j + Math.floor(rand() * (params.n - j))
      const t = perm[j]
      perm[j] = perm[k]
      perm[k] = t
      idxs[j] = perm[j]
    }
    if (params.cluster === 2) idxs.sort()
    plan.push(idxs)
  }
  return plan
}

/** Batches that together re-render every mounted row once, in index or random order. */
function planScramble(): Int32Array[] {
  const order = new Int32Array(params.n)
  for (let i = 0; i < params.n; i++) order[i] = i
  if (params.scramble === 2) {
    const rand = mulberry32(params.seed ^ 0x5eed)
    for (let i = params.n - 1; i > 0; i--) {
      const k = Math.floor(rand() * (i + 1))
      const t = order[i]
      order[i] = order[k]
      order[k] = t
    }
  }
  const count = Math.round(
    params.n * Math.min(1, Math.max(0, params.scrambleFrac)),
  )
  const size = Math.max(1, params.scrambleM)
  const batches: Int32Array[] = []
  for (let i = 0; i < count; i += size)
    batches.push(order.slice(i, Math.min(count, i + size)))
  return batches
}

const yieldTask = () =>
  new Promise<void>((resolve) => {
    const ch = new MessageChannel()
    ch.port1.onmessage = () => resolve()
    ch.port2.postMessage(0)
  })

interface FiberCounts {
  commits: number
  visited: number
  rendered: number
  bailed: number
  hostVisited: number
  hostUpdates: number
  hooks: number
  otherVisited: number
}

declare global {
  interface Window {
    __fiberCounts?: FiberCounts
    __result?: unknown
    __REACT_REDUX_SIGNALS_COUNTERS__?: Record<string, number>
    gc?: () => void
  }
}

function snapshot(ctl: ArmController, mutations: { records: number }) {
  return {
    ...(counts as Counts),
    ...(window.__fiberCounts ?? {}),
    domMutations: mutations.records,
    ...(ctl.libraryCounts?.() ?? {}),
  } as Record<string, number>
}

function domHash(container: HTMLElement): number {
  const text = container.textContent ?? ''
  let h = 2166136261
  for (let i = 0; i < text.length; i++)
    h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return h >>> 0
}

interface ProbeNode {
  next: ProbeNode | null
  value: number
}

let probeSink = 0
let probeList: ProbeNode | null = null
for (let i = 0; i < 20000; i++) probeList = { next: probeList, value: i }

/**
 * Fixed JS work (pointer chasing and integer math, no allocation) timed before
 * each dispatch. Its duration tracks CPU speed during the page, so dispatch
 * times can be divided by it to remove frequency drift.
 */
function calibrationProbe() {
  let sum = probeSink
  for (let pass = 0; pass < 4; pass++) {
    for (let node = probeList; node; node = node.next)
      sum = (sum + Math.imul(node.value, 31)) | 0
  }
  probeSink = sum
}

export async function runArm(ctl: ArmController) {
  try {
    const container = document.getElementById('root')!
    const root = createRoot(container)
    const tMount0 = performance.now()
    flushSync(() => root.render(ctl.element))
    const mountMs = performance.now() - tMount0
    const plan = planUpdates(params.warm + Math.max(params.maxD, params.dcount))
    const mutations = { records: 0 }
    let observer: MutationObserver | null = null
    if (params.count) {
      observer = new MutationObserver((recs) => {
        mutations.records += recs.length
      })
      observer.observe(container, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
      })
    }
    const step = (d: number) => {
      flushSync(() => ctl.update(plan[d], d))
      if (observer) mutations.records += observer.takeRecords().length
    }
    if (params.scramble > 0) {
      const batches = planScramble()
      for (let b = 0; b < batches.length; b++) {
        flushSync(() => ctl.update(batches[b], 1_000_000 + b))
        if (observer) observer.takeRecords()
        await yieldTask()
      }
      window.gc?.()
      await yieldTask()
    }
    for (let d = 0; d < params.warm; d++) {
      step(d)
      await yieldTask()
    }
    window.gc?.()
    await yieldTask()

    if (params.count) {
      const before = snapshot(ctl, mutations)
      const perDispatch: Record<string, number[]> = {}
      let prev = before
      for (let i = 0; i < params.dcount; i++) {
        step(params.warm + i)
        const now = snapshot(ctl, mutations)
        for (const key of Object.keys(now)) {
          ;(perDispatch[key] ??= []).push((now[key] ?? 0) - (prev[key] ?? 0))
        }
        prev = now
        await yieldTask()
      }
      const summary: Record<
        string,
        { mean: number; min: number; max: number }
      > = {}
      for (const [key, xs] of Object.entries(perDispatch)) {
        let sum = 0
        let min = Infinity
        let max = -Infinity
        for (const x of xs) {
          sum += x
          if (x < min) min = x
          if (x > max) max = x
        }
        summary[key] = { mean: sum / xs.length, min, max }
      }
      window.__result = {
        kind: 'count',
        params,
        mountMs,
        dispatches: params.dcount,
        counts: summary,
        domHash: domHash(container),
        activation: { reactVersion: React.version, ...ctl.activation() },
      }
      return
    }

    const times: number[] = []
    const calib: number[] = []
    let total = 0
    let d = params.warm
    while (
      (total < params.minMs || times.length < params.minD) &&
      times.length < params.maxD
    ) {
      const idxs = plan[d]
      const c0 = performance.now()
      calibrationProbe()
      calib.push(performance.now() - c0)
      const t0 = performance.now()
      flushSync(() => ctl.update(idxs, d))
      const dt = performance.now() - t0
      if (params.trace)
        performance.measure('cm-dispatch', { start: t0, end: t0 + dt })
      times.push(dt)
      total += dt
      d++
      if (params.gcEvery > 0 && times.length % params.gcEvery === 0)
        window.gc?.()
      await yieldTask()
    }
    window.__result = {
      kind: 'time',
      params,
      mountMs,
      dispatches: times.length,
      meanMs: total / times.length,
      times,
      calib,
      crossOriginIsolated: window.crossOriginIsolated,
      sink: readSink(),
      activation: { reactVersion: React.version, ...ctl.activation() },
    }
  } catch (e) {
    window.__result = { error: String(e instanceof Error ? e.stack : e) }
  }
}
