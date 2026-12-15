import React, { useLayoutEffect } from 'react'
import { renderApp } from '../../../common/store-harness'
import { NUM_COMMENT_POSTS } from '../constants'
import { addComment, invalidateTags } from './queries'
import App from './App'

// Same driver as ../index.tsx and ../dispatchers.ts.
function doRandomDispatch() {
  const roll = Math.random()
  if (roll < 0.4) {
    invalidateTags([{ type: 'Post' }])
  } else if (roll < 0.7) {
    const postId = Math.floor(Math.random() * NUM_COMMENT_POSTS)
    invalidateTags([{ type: 'Comment', id: `post-${postId}` }])
  } else {
    const postId = Math.floor(Math.random() * NUM_COMMENT_POSTS)
    addComment(postId, 'New comment')
  }
}

const RootApp = () => {
  useLayoutEffect(() => {
    setInterval(doRandomDispatch, 200)
  }, [])
  return <App />
}

renderApp(RootApp)
