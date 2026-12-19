import * as React from 'react'
import { runArm, type ArmController } from '../driver'
import { params } from '../params'
import { applyUpdate, derive, initialState, type State } from '../state'
import { rowView, Tree } from '../tree'

/**
 * Whole state in one context value; every row consumes it. The holder gets the
 * tree as children, so the update reaches rows only through context, not
 * through parent re-render. Mutant: rows are memo components fed by props, so
 * only changed rows render.
 */
function contextArm(): ArmController {
  let state = initialState()
  let setState: (s: State) => void = () => {}
  const Ctx = React.createContext<State>(state)

  function Holder({ children }: { children: React.ReactNode }) {
    const [s, set] = React.useState(state)
    setState = set
    return <Ctx.Provider value={s}>{children}</Ctx.Provider>
  }
  function RowC({ i }: { i: number }) {
    const row = React.useContext(Ctx).rows[i]
    return rowView(row, derive(row, params.s))
  }

  const PropRow = React.memo(function PropRow({
    row,
  }: {
    row: State['rows'][number]
  }) {
    return rowView(row, derive(row, params.s))
  })
  function PropsHolder() {
    const [s, set] = React.useState(state)
    setState = set
    const rows: React.ReactElement[] = []
    for (let i = 0; i < params.n; i++)
      rows.push(<PropRow key={i} row={s.rows[i]} />)
    return <div className="tree">{rows}</div>
  }

  return {
    element: params.mutant ? (
      <PropsHolder />
    ) : (
      <Holder>
        <Tree RowC={RowC} />
      </Holder>
    ),
    update(idxs, tick) {
      state = applyUpdate(state, idxs, tick)
      setState(state)
    },
    activation: () => ({ library: 'React context (one value)' }),
  }
}

void runArm(contextArm())
