import * as React from 'react'
import { params } from './params'
import { groupRange, type Row } from './state'

export type RowComponent = React.ComponentType<{ i: number }>

/** One element per cell; called from inside each arm's row component so the row is a single component fiber. */
export function rowView(row: Row, derived: number): React.ReactElement {
  const cells = row.cells
  const children: React.ReactElement[] = new Array(cells.length)
  for (let k = 0; k < cells.length; k++)
    children[k] = <span key={k}>{cells[k]}</span>
  return (
    <div className="row" data-d={derived & 1}>
      <span>{row.price}</span>
      {children}
    </div>
  )
}

function Group({ gi, RowC }: { gi: number; RowC: RowComponent }) {
  const [start, end] = groupRange(gi)
  const rows: React.ReactElement[] = []
  for (let i = start; i < end; i++) rows.push(<RowC key={i} i={i} />)
  return <div className="group">{rows}</div>
}

export function Tree({ RowC }: { RowC: RowComponent }) {
  const groups: React.ReactElement[] = []
  for (let gi = 0; gi < params.g; gi++)
    groups.push(<Group key={gi} gi={gi} RowC={RowC} />)
  return <div className="tree">{groups}</div>
}
