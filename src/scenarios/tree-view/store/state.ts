import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import type { TreeNode, TreeState } from '../generateTree'

type Store<T> = ReturnType<typeof createStore<T>>
export type NodeStore = Store<TreeNode | undefined>

// One store per node. `tree` mirrors the Redux state object (same keys, same
// insertion order), so the driver's Object.keys() picks the same nodes.
let tree: TreeState = {}
const stores = new Map<number | string, NodeStore>()

export function initTree(initial: TreeState) {
  tree = initial
  for (const key of Object.keys(initial)) {
    stores.set(initial[key].id, createStore(initial[key]))
  }
}

export const getTree = () => tree
// A deleted node keeps its store in the map, so a render that still sees an
// older parent never looks up a missing store.
export const getNodeStore = (id: number | string) => stores.get(id)!

function write(node: TreeNode) {
  tree[node.id] = node
  stores.get(node.id)!.update(node)
}

let nextId = 0

export function increment(nodeId: number | string) {
  timed('tree/increment', () => {
    const node = tree[nodeId]
    write({ ...node, counter: node.counter + 1 })
  })
}

export function addChildNode(parentId: number | string) {
  const childId = `new_${nextId++}`
  timed('tree/addChildNode', () => {
    const child: TreeNode = { id: childId, counter: 0, parentId, childIds: [] }
    tree[childId] = child
    stores.set(childId, createStore(child))
    const parent = tree[parentId]
    write({ ...parent, childIds: [...parent.childIds, childId] })
  })
}

export function deleteNode(nodeId: number | string) {
  timed('tree/deleteNode', () => {
    const node = tree[nodeId]
    if (!node) return
    // Same filter as the Redux reducer. The driver passes Object.keys()
    // strings, so a numeric child id is never removed from its parent here,
    // in either version; the deleted node then renders null because its
    // value is gone (the Redux selector returns undefined).
    if (node.parentId !== null) {
      const parent = tree[node.parentId]
      if (parent) {
        write({ ...parent, childIds: parent.childIds.filter((id) => id !== nodeId) })
      }
    }
    stores.get(node.id)!.update(undefined)
    // Like the Redux version, every descendant is dropped from the state.
    const toDelete: (number | string)[] = [nodeId]
    for (let i = 0; i < toDelete.length; i++) {
      const n = tree[toDelete[i]]
      if (n) toDelete.push(...n.childIds)
    }
    for (const id of toDelete) delete tree[id]
  })
}
