import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { NUM_POSTS, NUM_USERS } from '../constants'
import { updateScore, addComment, updateRole, nextCommentId } from './state'
import App from './App'

// Store analog of the Redux scenario: posts, comments and users are one store
// each, and the tiered derived data (comment counts, posts by user, category
// stats) is computed in render from use(posts)/use(comments) through shared
// weakMemo caches (./derived.ts) instead of createSelector.

let commentId = nextCommentId

const roles: Array<'admin' | 'user'> = ['admin', 'user']

const doRandomDispatch = () => {
  const roll = Math.random()
  if (roll < 0.6) {
    const id = Math.floor(Math.random() * NUM_POSTS)
    updateScore(id, Math.floor(Math.random() * 101))
  } else if (roll < 0.85) {
    addComment({
      id: commentId,
      postId: Math.floor(Math.random() * NUM_POSTS),
      userId: Math.floor(Math.random() * NUM_USERS),
      text: `Comment ${commentId}`,
    })
    commentId++
  } else {
    const id = Math.floor(Math.random() * NUM_USERS)
    updateRole(id, roles[Math.floor(Math.random() * roles.length)])
  }
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomDispatch, 25)
  }, [])
  return <App />
}

renderApp(RootApp)
