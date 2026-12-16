import React, { use } from 'react'
import { getPosts, getUser, getComments } from './queries'

export function PostList({ page }: { page: number }) {
  const { data: posts, isFetching } = use(getPosts(page))
  return (
    <div>
      <div>
        Page {page} {isFetching ? '(loading)' : `(${posts?.length ?? 0} posts)`}
      </div>
      {posts?.map((p) => (
        <span key={p.id}>{p.title}: {p.score} </span>
      ))}
    </div>
  )
}

// The Redux version narrows the result with selectFromResult. Here the
// component reads the entry; it re-renders when the entry changes, and the
// compiler skips rebuilding the output when the count and flag are equal.
export function PostCount({ page }: { page: number }) {
  const { data, isFetching } = use(getPosts(page))
  const postCount = data?.length ?? 0
  return (
    <div>
      Page {page}: {isFetching ? '...' : postCount} posts
    </div>
  )
}

export function UserCard({ userId }: { userId: number }) {
  const { data: user, isFetching } = use(getUser(userId))
  return (
    <div>
      {isFetching
        ? 'Loading...'
        : user
          ? `${user.name} (${user.role})`
          : 'Unknown'}
    </div>
  )
}

export function CommentSection({ postId }: { postId: number }) {
  const { data: comments, isFetching } = use(getComments(postId))
  return (
    <div>
      Post {postId}: {isFetching ? '...' : `${comments?.length ?? 0} comments`}
    </div>
  )
}
