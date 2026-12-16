import React from 'react'
import { useSelector } from 'react-redux'
import { selectPostById } from '../state'
import {
  selectCommentCountByPost,
  selectUserPostCount,
  selectUserTopTitle,
  selectCategoryPostCount,
  selectCategoryAvgScore,
} from './selectors'
import type { RootState } from '../state'

// Tier 1: direct entity lookup
export const PostCard = React.memo(function PostCard({
  postId,
}: {
  postId: number
}) {
  const post = useSelector((state: RootState) => selectPostById(state, postId))
  if (!post) return null
  return (
    <div>
      {post.title}: {post.score}
    </div>
  )
})

// Tier 2: post + derived comment count (O(1) lookup in the shared count map)
export const PostWithComments = React.memo(function PostWithComments({
  postId,
}: {
  postId: number
}) {
  const post = useSelector((state: RootState) => selectPostById(state, postId))
  const commentCount = useSelector(
    (state: RootState) => selectCommentCountByPost(state).get(postId) ?? 0
  )
  if (!post) return null
  return (
    <div>
      {post.title} ({commentCount} comments)
    </div>
  )
})

// Tier 3: filtered + sorted posts per user (shared group-by map)
export const UserPostList = React.memo(function UserPostList({
  userId,
}: {
  userId: number
}) {
  const count = useSelector((state: RootState) =>
    selectUserPostCount(state, userId)
  )
  const topTitle = useSelector((state: RootState) =>
    selectUserTopTitle(state, userId)
  )
  return (
    <div>
      {count} posts, top: {topTitle}
    </div>
  )
})

// Tier 4: aggregated category statistics (shared per-category stats map)
export const CategoryStats = React.memo(function CategoryStats({
  category,
}: {
  category: string
}) {
  const postCount = useSelector((state: RootState) =>
    selectCategoryPostCount(state, category)
  )
  const avgScore = useSelector((state: RootState) =>
    selectCategoryAvgScore(state, category)
  )
  return (
    <div>
      {category}: {postCount} posts, avg {avgScore.toFixed(1)}
    </div>
  )
})
