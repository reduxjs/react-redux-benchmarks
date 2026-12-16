// Per-interaction timings for scenarios that drive discrete user actions
// (for example a screen switch) instead of a fixed-rate dispatch loop.
// A scenario calls `startInteraction(name)` right before dispatching, React
// code calls `markCommit()` from a layout effect, and the scenario awaits
// `finishInteraction()`, which resolves after the next macrotask so it also
// covers microtask-scheduled renders and synchronously flushed effects.

export interface InteractionSeriesStats {
  count: number
  mean: number
  p50: number
  p95: number
  max: number
  commitMean: number | null
  commitP50: number | null
}

interface Sample {
  total: number
  commit: number | null
}

const series: Record<string, Sample[]> = {}

let current: { name: string; start: number; commit: number | null } | null =
  null

export function startInteraction(name: string) {
  current = { name, start: performance.now(), commit: null }
}

export function markCommit() {
  if (current && current.commit === null) {
    current.commit = performance.now() - current.start
  }
}

const nextMacrotask = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })

// The use-store arm sets this to wait for the transition's commit before the
// trailing macrotask. Without it a transition render that yields to the
// scheduler would land after the sample closes and be undercounted.
let waitForCommit: (() => Promise<boolean>) | null = null
let missedCommits = 0
export function setCommitWaiter(fn: () => Promise<boolean>) {
  waitForCommit = fn
}

export async function finishInteraction(): Promise<number> {
  const interaction = current
  if (!interaction) return 0
  if (waitForCommit && interaction.commit === null) {
    if (!(await waitForCommit())) missedCommits++
  }
  await Promise.resolve()
  await nextMacrotask()
  const total = performance.now() - interaction.start
  ;(series[interaction.name] ??= []).push({
    total,
    commit: interaction.commit,
  })
  current = null
  return total
}

// Records a sample measured by the caller, for windows that span several
// interactions (for example switch + history load + mark-read).
export function recordInteraction(
  name: string,
  total: number,
  commit: number | null = null,
) {
  ;(series[name] ??= []).push({ total, commit })
}

function pct(sorted: number[], p: number) {
  if (sorted.length === 0) return 0
  return sorted[Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)]
}

export function getInteractionStats(): Record<string, InteractionSeriesStats> {
  const out: Record<string, InteractionSeriesStats> = {}
  for (const [name, samples] of Object.entries(series)) {
    const totals = samples.map((s) => s.total).sort((a, b) => a - b)
    const commits = samples
      .map((s) => s.commit)
      .filter((c): c is number => c !== null)
      .sort((a, b) => a - b)
    out[name] = {
      count: totals.length,
      mean: totals.reduce((a, b) => a + b, 0) / Math.max(1, totals.length),
      p50: pct(totals, 50),
      p95: pct(totals, 95),
      max: totals[totals.length - 1] ?? 0,
      commitMean: commits.length
        ? commits.reduce((a, b) => a + b, 0) / commits.length
        : null,
      commitP50: commits.length ? pct(commits, 50) : null,
    }
  }
  if (missedCommits > 0) {
    out['(no commit within 2s)'] = {
      count: missedCommits, mean: 0, p50: 0, p95: 0, max: 0,
      commitMean: null, commitP50: null,
    }
  }
  return out
}

// @ts-ignore
window.getInteractionStats = getInteractionStats
