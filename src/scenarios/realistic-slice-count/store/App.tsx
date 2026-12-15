import React, { use } from 'react'
import { NUMBER_OF_COMPONENTS, NUMBER_OF_SLICES } from '../constants'
import { features } from './state'

const createComponent = (index: number) => {
  const feature = features[index % NUMBER_OF_SLICES].stores
  const readsCounter = index % 3 !== 0

  return function Component() {
    // Conditional read: a component subscribes to `counter` or to `meta`,
    // whichever it renders.
    const counter = readsCounter
      ? use(feature.counter)
      : use(feature.meta).updatedAt
    const enabled = use(feature.settings).enabled
    return (
      <div>
        {counter}
        {enabled ? ' on' : ' off'}
      </div>
    )
  }
}

const components = Array.from({ length: NUMBER_OF_COMPONENTS }).map(
  (_, index) => createComponent(index),
)

function App() {
  return (
    <div>
      {components.map((Component, index) => (
        <Component key={index} />
      ))}
    </div>
  )
}

export default App
