// use(store) port of tree-view: one store per node instead of one Redux
// object read by a per-node selector. An increment notifies one Node; adding
// or deleting a child notifies the parent, whose new childIds mount or
// unmount the subtree the same way the Redux version does.
import React, { useLayoutEffect } from 'react'
// @ts-ignore
import seedrandom from 'seedrandom'

import { renderApp } from '../../../common/store-harness'
import generateTree from '../generateTree'
import { addChildNode, deleteNode, getTree, increment, initTree } from './state'
import Node from './Node'

seedrandom('test seed', { global: true })

initTree(generateTree(5000))

function getRandomNodeId(): string {
  const keys = Object.keys(getTree())
  return keys[Math.floor(Math.random() * keys.length)]
}

function doRandomAction() {
  const roll = Math.random() * 100

  if (roll < 60) {
    increment(getRandomNodeId())
  } else if (roll < 90) {
    addChildNode(getRandomNodeId())
  } else {
    const keys = Object.keys(getTree()).filter((k) => k !== '0')
    if (keys.length === 0) return
    const nodeId = keys[Math.floor(Math.random() * keys.length)]
    deleteNode(nodeId)
  }
}

const TreeViewApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomAction, 25)
  }, [])

  return <Node id={0} />
}

renderApp(TreeViewApp)
