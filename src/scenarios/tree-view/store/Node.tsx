import React, { use } from 'react'
import { addChildNode, deleteNode, getNodeStore, increment } from './state'

export default function Node({ id }: { id: number | string }) {
  const node = use(getNodeStore(id))
  if (!node) return null
  const { counter, parentId, childIds } = node

  return (
    <div>
      Counter #{id}: {counter}{' '}
      <button className="increment" onClick={() => increment(id)}>
        +
      </button>{' '}
      {parentId !== null && (
        <a
          href="#"
          className="deleteNode"
          onClick={(e) => {
            e.preventDefault()
            deleteNode(id)
          }}
          style={{ color: 'lightgray', textDecoration: 'none' }}
        >
          Delete
        </a>
      )}
      <ul>
        {childIds.map((childId) => (
          <li key={childId}>
            <Node id={childId} />
          </li>
        ))}
        <li key="add">
          <a
            href="#"
            className="addChild"
            onClick={(e) => {
              e.preventDefault()
              addChildNode(id)
            }}
          >
            Add child
          </a>
        </li>
      </ul>
    </div>
  )
}
