import React, { use, useEffect } from 'react'
import { createStringId } from '../strings'
import { TEXT_INPUT_MOD } from '../constants'
import { counters, getStringStore, initializeString } from './state'

function Counter({ idx }: { idx: number }) {
  return <div>Value: {use(counters[idx])}</div>
}

function TextDisplay({
  idx,
  inputId,
  children,
}: {
  idx: number
  inputId: number
  children: React.ReactNode
}) {
  const stringId = createStringId(idx, inputId)
  const text = use(getStringStore(stringId)) || 'unknown'

  useEffect(() => {
    initializeString(stringId)
  }, [])

  return (
    <div>
      Text {stringId}:<br />
      <textarea value={text} />
      {children}
    </div>
  )
}

export default function Slice({
  remainingDepth,
  idx,
}: {
  remainingDepth: number
  idx: number
}) {
  if (remainingDepth > 0) {
    let renderedChild = (
      <div>
        {idx}.{remainingDepth}
        <div>
          <Slice idx={idx} remainingDepth={remainingDepth - 1} />
        </div>
      </div>
    )

    if (remainingDepth % TEXT_INPUT_MOD === 0) {
      renderedChild = (
        <TextDisplay idx={idx} inputId={remainingDepth / TEXT_INPUT_MOD}>
          {renderedChild}
        </TextDisplay>
      )
    }

    return renderedChild
  }

  return <Counter idx={idx} />
}
