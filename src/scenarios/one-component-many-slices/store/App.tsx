import React, { use } from 'react'
import { counters } from './state'

function Component() {
  return <div>{use(counters[0])}</div>
}

function App() {
  return (
    <div>
      <Component />
    </div>
  )
}

export default App
