import React, { use } from 'react'
import { NUMBER_OF_COMPONENTS } from '../constants'
import { counters } from './state'

const createComponent = (index: number) => {
  return function Component() {
    // Subscribes to every counter to read one, so each update re-renders all
    // components (the compiler still reuses the unchanged <div>).
    const counter = use(counters)[index]
    return <div>{counter}</div>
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
