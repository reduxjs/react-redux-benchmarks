import React, { use } from 'react'
import { comments, posts } from './state'
import { categoryStats, commentCountsByPost, postsByUser } from './derived'

// Tier 1: direct entity lookup
export function PostCard({ postId }: { postId: number }) {
  const post = use(posts)[postId]
  if (!post) return null
  return (
    <div>
      {post.title}: {post.score}
    </div>
  )
}

// Tier 2: post + derived comment count
export function PostWithComments({ postId }: { postId: number }) {
  const post = use(posts)[postId]
  if (!post) return null
  const commentCount = commentCountsByPost(use(comments)).get(postId) ?? 0
  return (
    <div>
      {post.title} ({commentCount} comments)
    </div>
  )
}

// Tier 3: filtered + sorted posts per user
export function UserPostList({ userId }: { userId: number }) {
  const userPosts = postsByUser(use(posts))(userId)
  return (
    <div>
      {userPosts.length} posts, top: {userPosts[0]?.title}
    </div>
  )
}

// Tier 4: aggregated category statistics
export function CategoryStats({ category }: { category: string }) {
  const stats = categoryStats(use(posts))(use(comments))(category)
  return (
    <div>
      {category}: {stats.postCount} posts, avg {stats.avgScore.toFixed(1)}
    </div>
  )
}
