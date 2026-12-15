import React from 'react'
import Slice from './Slice'
import * as c from '../constants'
import {
  appendMany,
  appendRandomCharacter,
  incrementMany,
  incrementRandomCounter,
} from './state'

const slices = Array.from({ length: c.NUMBER_OF_SLICES }).map((_, idx) => idx)

export default function App() {
  return (
    <div>
      <div>
        <button id="incrementRandom" onClick={incrementRandomCounter}>
          Update Random Counter
        </button>
        <button id="incrementFifth" onClick={() => incrementMany(5)}>
          Update 1/5 Counters
        </button>
        <button id="incrementThird" onClick={() => incrementMany(3)}>
          Update 1/3 Counters
        </button>
        <button id="appendRandomCharacter" onClick={appendRandomCharacter}>
          Append Random Char
        </button>
        <button id="appendMany" onClick={appendMany}>
          Append Char to Many
        </button>
      </div>
      <div className="row">
        {slices.map((slice, idx) => (
          <div style={{ display: 'inline-block', minWidth: 70 }} key={idx}>
            <Slice idx={slice} remainingDepth={c.TREE_DEPTH} />
          </div>
        ))}
      </div>
    </div>
  )
}
