import React, { use } from 'react'
import * as c from '../constants'
import { inputs, updateInput } from './state'

export default function Form({ id }: { id: number }) {
  const text = use(inputs[id])

  const fillers = Array.from({
    length: c.NUMBER_OF_CHECKBOXES_PER_FORM,
  }).map((_, i) => <input type="checkbox" key={i} />)

  return (
    <>
      <form style={{ display: 'flex', alignItems: 'flex-start' }}>
        Form {id}:
        <textarea
          id={`input-${id}`}
          value={text}
          onChange={(e) => updateInput(id, e.target.value)}
        />
      </form>
      <div>{fillers}</div>
    </>
  )
}
