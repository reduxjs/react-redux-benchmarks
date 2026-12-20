import { COUNT, counts, params } from './params'

export interface Row {
  id: number
  price: number
  cells: number[]
}

export interface State {
  rows: Row[]
}

export function makeRow(id: number): Row {
  const cells: number[] = new Array(params.w)
  for (let k = 0; k < params.w; k++) cells[k] = (id * 7 + k) % 1000
  return { id, price: id % 997, cells }
}

export function initialState(): State {
  const total = params.n + params.u
  const rows: Row[] = new Array(total)
  for (let i = 0; i < total; i++) rows[i] = makeRow(i)
  return { rows }
}

export function nextRow(old: Row, tick: number): Row {
  const w = old.cells.length
  const cells: number[] = new Array(w)
  for (let k = 0; k < w; k++) cells[k] = (old.cells[k] + tick + k + 1) % 1000
  if (COUNT) {
    counts.rowsCreated++
    counts.cellsCreated += w
  }
  return { id: old.id, price: (old.price + tick + 1) % 100000, cells }
}

/** Immutable update by hand: one copy of the rows array plus one new object per changed row. */
export function applyUpdate(
  state: State,
  idxs: Int32Array,
  tick: number,
): State {
  const rows = state.rows.slice()
  if (COUNT) counts.slotsCopied += rows.length
  for (let j = 0; j < idxs.length; j++) {
    const i = idxs[j]
    rows[i] = nextRow(rows[i], tick)
  }
  return { rows }
}

let sink = 0
/** s units of integer work on the row; the result feeds a global so it can't be dropped. */
export function derive(row: Row, s: number): number {
  let h = row.price | 0
  const iters = s * 16
  for (let i = 0; i < iters; i++) h = Math.imul(h ^ i, 0x9e3779b1) >>> 0
  sink ^= h
  if (COUNT) {
    counts.deriveCalls++
    counts.deriveUnits += s
  }
  return h
}
export const readSink = () => sink

/** Rows mounted under group gi. */
export function groupRange(gi: number): [number, number] {
  const per = Math.ceil(params.n / params.g)
  return [gi * per, Math.min(params.n, (gi + 1) * per)]
}
