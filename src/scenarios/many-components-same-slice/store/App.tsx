import React, { use } from 'react'
import * as c from '../constants'
import { counter } from './state'

function Component() {
  return <div>{use(counter)}</div>
}

function App() {
  return (
    <div>
      {Array.from({ length: c.NUMBER_OF_COMPONENTS }).map((_, index) => (
        <Component key={index} />
      ))}
    </div>
  )
}

export default App
