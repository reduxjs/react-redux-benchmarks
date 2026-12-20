export interface Params {
  arm: string
  /** Mounted rows (subscribers). */
  n: number
  /** Rows changed per update. */
  m: number
  /** Extra cells per row (host fibers and copied fields per changed row). */
  w: number
  /** Derivation work units per derive call. */
  s: number
  /** Group components between the root and the rows (tree fan-out). */
  g: number
  /** Entities in state that no component renders. */
  u: number
  seed: number
  warm: number
  minMs: number
  minD: number
  maxD: number
  /** Dispatches measured in a count pass. */
  dcount: number
  count: boolean
  mutant: boolean
  /** Force a full GC outside timing every this many timed dispatches (0 = never). */
  gcEvery: number
  /**
   * Layout of the changed rows in each update: 0 = random rows in random order,
   * 1 = one contiguous block of rows, 2 = random rows sorted by index,
   * 3 = rows evenly spaced `gap` apart starting at a random row.
   */
  cluster: number
  /** Distance between consecutive changed rows when cluster = 3. */
  gap: number
  /**
   * Re-render every mounted row once after mount, before warmup: 0 = no,
   * 1 = rows in index order, 2 = rows in random order. Sets the heap order of
   * the objects each row render allocates, separately from the update pattern.
   */
  scramble: number
  /** Rows per dispatch in the scramble pass. */
  scrambleM: number
  /**
   * Fraction of mounted rows the scramble pass re-renders. With scramble = 2
   * this is a random subset in random order; the other rows keep mount order.
   */
  scrambleFrac: number
  /** Emit a performance.measure per timed dispatch so a Chromium trace can attribute GC time to dispatches. */
  trace: boolean
}

const q = new URLSearchParams(location.search)
const num = (key: string, fallback: number) => {
  const v = q.get(key)
  return v === null ? fallback : Number(v)
}

export const params: Params = {
  arm: q.get('arm') ?? '',
  n: num('n', 2000),
  m: num('m', 20),
  w: num('w', 4),
  s: num('s', 1),
  g: num('g', 1),
  u: num('u', 0),
  seed: num('seed', 1),
  warm: num('warm', 60),
  minMs: num('minMs', 1500),
  minD: num('minD', 30),
  maxD: num('maxD', 400),
  dcount: num('dcount', 30),
  count: q.get('count') === '1',
  mutant: q.get('mutant') === '1',
  gcEvery: num('gcEvery', 0),
  trace: q.get('trace') === '1',
  cluster: num('cluster', 0),
  gap: num('gap', 1),
  scramble: num('scramble', 0),
  scrambleM: num('scrambleM', 100),
  scrambleFrac: num('scrambleFrac', 1),
}

export const COUNT = params.count

/** Harness-level counts, incremented only on count pages. */
export const counts = {
  checks: 0,
  deriveCalls: 0,
  deriveUnits: 0,
  slotsCopied: 0,
  rowsCreated: 0,
  cellsCreated: 0,
  storeUpdates: 0,
}
export type Counts = typeof counts
