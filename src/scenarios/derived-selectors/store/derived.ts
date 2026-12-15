import { weakMemo } from './weakMemo'
import type { Comment, Post } from './state'

// The Redux version derives these per component with createSelector calls
// whose single-entry cache is shared by every instance (different args), so
// they recompute per component per dispatch. Here each derivation runs once
// per input object and is shared by all readers.

// Tier 2: comment count per post.
export const commentCountsByPost = weakMemo((comments: Comment[]) => {
  const counts = new Map<number, number>()
  for (const c of comments) counts.set(c.postId, (counts.get(c.postId) ?? 0) + 1)
  return counts
})

// Tier 3: posts per user, sorted by score desc.
const EMPTY: Post[] = []
export const postsByUser = weakMemo((posts: Post[]) => {
  const byUser = new Map<number, Post[]>()
  for (const p of posts) {
    let list = byUser.get(p.userId)
    if (!list) byUser.set(p.userId, (list = []))
    list.push(p)
  }
  for (const list of byUser.values()) list.sort((a, b) => b.score - a.score)
  return (userId: number) => byUser.get(userId) ?? EMPTY
})

// Tier 4: stats per category, keyed by posts then comments.
export interface CategoryStats {
  postCount: number
  avgScore: number
  commentCount: number
}
const EMPTY_STATS: CategoryStats = { postCount: 0, avgScore: 0, commentCount: 0 }
export const categoryStats = weakMemo((posts: Post[]) => {
  const postCategory = new Map<number, string>()
  const totals = new Map<string, { count: number; score: number }>()
  for (const p of posts) {
    postCategory.set(p.id, p.category)
    const t = totals.get(p.category) ?? { count: 0, score: 0 }
    t.count++
    t.score += p.score
    totals.set(p.category, t)
  }
  return weakMemo((comments: Comment[]) => {
    const commentsByCategory = new Map<string, number>()
    for (const c of comments) {
      const cat = postCategory.get(c.postId)
      if (cat !== undefined)
        commentsByCategory.set(cat, (commentsByCategory.get(cat) ?? 0) + 1)
    }
    const stats = new Map<string, CategoryStats>()
    for (const [cat, t] of totals) {
      stats.set(cat, {
        postCount: t.count,
        avgScore: t.count > 0 ? t.score / t.count : 0,
        commentCount: commentsByCategory.get(cat) ?? 0,
      })
    }
    return (category: string) => stats.get(category) ?? EMPTY_STATS
  })
})
