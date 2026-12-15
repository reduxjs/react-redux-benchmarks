import { createSelector } from '@reduxjs/toolkit'
import { selectAllPosts, selectAllComments } from '../state'
import type { Post } from '../state'

// Shared derived indexes: each is built once per changed posts/comments array
// (reselect memoizes on the input array) and read in O(1) by every component.

// postId -> number of comments (rebuilt only when comments change)
export const selectCommentCountByPost = createSelector(
  [selectAllComments],
  (comments) => {
    const counts = new Map<number, number>()
    for (const c of comments) {
      counts.set(c.postId, (counts.get(c.postId) ?? 0) + 1)
    }
    return counts
  }
)

// userId -> that user's posts sorted by score desc (stable, same as stock)
export const selectPostsByUserMap = createSelector(
  [selectAllPosts],
  (posts) => {
    const groups = new Map<number, Post[]>()
    for (const p of posts) {
      const g = groups.get(p.userId)
      if (g) g.push(p)
      else groups.set(p.userId, [p])
    }
    for (const g of groups.values()) g.sort((a, b) => b.score - a.score)
    return groups
  }
)

const EMPTY: Post[] = []

// Primitive-returning accessors so components only re-render on visible change.
export const selectUserPostCount = (state: any, userId: number): number =>
  (selectPostsByUserMap(state).get(userId) ?? EMPTY).length

export const selectUserTopTitle = (
  state: any,
  userId: number
): string | undefined => (selectPostsByUserMap(state).get(userId) ?? EMPTY)[0]?.title

export interface CategoryStatsValue {
  postCount: number
  avgScore: number
  commentCount: number
}

// category -> aggregate stats, computed in one pass per changed posts/comments
export const selectCategoryStatsMap = createSelector(
  [selectAllPosts, selectAllComments],
  (posts, comments) => {
    const byCat = new Map<string, Post[]>()
    const catOfPost = new Map<number, string>()
    for (const p of posts) {
      const g = byCat.get(p.category)
      if (g) g.push(p)
      else byCat.set(p.category, [p])
      catOfPost.set(p.id, p.category)
    }
    const commentCounts = new Map<string, number>()
    for (const c of comments) {
      const cat = catOfPost.get(c.postId)
      if (cat !== undefined) {
        commentCounts.set(cat, (commentCounts.get(cat) ?? 0) + 1)
      }
    }
    const out = new Map<string, CategoryStatsValue>()
    for (const [cat, catPosts] of byCat) {
      out.set(cat, {
        postCount: catPosts.length,
        avgScore: catPosts.reduce((sum, p) => sum + p.score, 0) / catPosts.length,
        commentCount: commentCounts.get(cat) ?? 0,
      })
    }
    return out
  }
)

const ZERO_STATS: CategoryStatsValue = { postCount: 0, avgScore: 0, commentCount: 0 }

export const selectCategoryPostCount = (state: any, category: string): number =>
  (selectCategoryStatsMap(state).get(category) ?? ZERO_STATS).postCount

export const selectCategoryAvgScore = (state: any, category: string): number =>
  (selectCategoryStatsMap(state).get(category) ?? ZERO_STATS).avgScore
