import React, { Suspense, use, useDeferredValue } from 'react'
import { useSelector } from 'react-redux'

import type { RootState } from './state'
import { loadDetail } from './data'

function Detail({ id }: { id: number }) {
  const data = use(loadDetail(id))
  return (
    <ul>
      {data.lines.map((line, i) => (
        <li key={i}>{line}</li>
      ))}
    </ul>
  )
}

function SyncPanel() {
  const id = useSelector((state: RootState) => state.detail.syncId)
  return (
    <section>
      <h2>Sync {id}</h2>
      <Suspense fallback={<p>Loading…</p>}>
        <Detail id={id} />
      </Suspense>
    </section>
  )
}

function DeferredPanel() {
  const id = useDeferredValue(
    useSelector((state: RootState) => state.detail.deferredId),
  )
  return (
    <section>
      <h2>Deferred {id}</h2>
      <Suspense fallback={<p>Loading…</p>}>
        <Detail id={id} />
      </Suspense>
    </section>
  )
}

function App() {
  return (
    <div>
      <SyncPanel />
      <DeferredPanel />
    </div>
  )
}

export default App
