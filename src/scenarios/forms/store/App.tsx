import React from 'react'
import Form from './Form'
import * as c from '../constants'
import { typeTextInRandomInput } from '../inputs'

async function infiniteBobRoss() {
  while (true) {
    await typeTextInRandomInput()
  }
}

// The Redux App reads Object.keys(state) once (its equality fn always returns
// true), so the list is fixed after mount. Here it is a constant.
const slices = Array.from({ length: c.NUMBER_OF_INPUTS }, (_, i) => i)

export default function App() {
  return (
    <div>
      <button onClick={infiniteBobRoss}>Type Text</button>
      <div className="row">
        {slices.map((slice) => (
          <div style={{ display: 'inline-block', minWidth: 70 }} key={slice}>
            <Form id={slice} />
          </div>
        ))}
      </div>
    </div>
  )
}
