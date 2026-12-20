import React, { useDeferredValue } from 'react'
import { useSelector } from 'react-redux'

import type { RootState } from './state'

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <span title={label}>
      {label}: {value}
    </span>
  )
}

// Several components per row, so the deferred list render runs longer than
// React's 5 ms time slice and yields.
const Row = React.memo(function Row({ id }: { id: number }) {
  const item = useSelector((state: RootState) => state.list.byId[id])
  return (
    <li>
      <Cell label="name" value={item.name} />
      <Cell label="price" value={item.price.toFixed(2)} />
      <Cell label="code" value={item.name.slice(0, 3).toUpperCase()} />
      <Cell label="id" value={String(item.id)} />
    </li>
  )
})

const List = React.memo(function List({ filter }: { filter: string }) {
  const ids = useSelector((state: RootState) => state.list.ids)
  const byId = useSelector((state: RootState) => state.list.byId)
  const visible = filter
    ? ids.filter((id) => byId[id].name.includes(filter))
    : ids
  return (
    <ul>
      {visible.map((id) => (
        <Row key={id} id={id} />
      ))}
    </ul>
  )
})

function Header() {
  const tick = useSelector((state: RootState) => state.list.tick)
  const filter = useSelector((state: RootState) => state.list.filter)
  return (
    <div>
      Tick {tick}, filter "{filter}"
    </div>
  )
}

function App() {
  const filter = useSelector((state: RootState) => state.list.filter)
  const direct = useSelector((state: RootState) => state.list.direct)
  const deferredFilter = useDeferredValue(filter)
  return (
    <div>
      <Header />
      <List filter={direct ? filter : deferredFilter} />
    </div>
  )
}

export default App
