import React, { use } from 'react'
import { NUMBER_OF_COMPONENTS } from '../constants'
import { counters } from './state'

const createComponent = (index: number) => {
  const counter = counters[index]
  return function Component() {
    return <div>{use(counter)}</div>
  }
}

function App() {
  return (
    <div>
      {Array.from({ length: NUMBER_OF_COMPONENTS }).map((_, index) => {
        // App is rendered only once, so components are not re-created
        const Component = createComponent(index)
        return <Component key={index} />
      })}
    </div>
  )
}

export default App
