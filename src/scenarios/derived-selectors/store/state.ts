import { unstable_createStore as createStore } from 'react'
import { timed } from '../../../common/store-harness'
import { NUM_USERS, NUM_POSTS, NUM_COMMENTS, CATEGORIES } from '../constants'

export interface User {
  id: number
  name: string
  role: 'admin' | 'user'
}

export interface Post {
  id: number
  userId: number
  title: string
  score: number
  category: string
}

export interface Comment {
  id: number
  postId: number
  userId: number
  text: string
}

// Seed data, generated in the same order with the same Math.random calls as
// ../state.ts (which doesn't export its seeds).
const roles: Array<'admin' | 'user'> = ['admin', 'user']

const seedUsers: User[] = Array.from({ length: NUM_USERS }, (_, i) => ({
  id: i,
  name: `User ${i}`,
  role: roles[i % roles.length],
}))

const seedPosts: Post[] = Array.from({ length: NUM_POSTS }, (_, i) => ({
  id: i,
  userId: Math.floor(Math.random() * NUM_USERS),
  title: `Post ${i}`,
  score: Math.floor(Math.random() * 101),
  category: CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)],
}))

const seedComments: Comment[] = Array.from({ length: NUM_COMMENTS }, (_, i) => ({
  id: i,
  postId: Math.floor(Math.random() * NUM_POSTS),
  userId: Math.floor(Math.random() * NUM_USERS),
  text: `Comment ${i}`,
}))

// One store per collection, holding an array indexed by id (ids are dense,
// like the entity adapter's ids). The Redux version's entity adapters keep
// the same data as {ids, entities}.
export const users = createStore(seedUsers)
export const posts = createStore(seedPosts)
export const comments = createStore(seedComments)

let usersValue = seedUsers
let postsValue = seedPosts
let commentsValue = seedComments

export function updateScore(id: number, score: number) {
  timed('posts/updateScore', () => {
    postsValue = postsValue.slice()
    postsValue[id] = { ...postsValue[id], score }
    posts.update(postsValue)
  })
}

export function addComment(comment: Comment) {
  timed('comments/addComment', () => {
    commentsValue = [...commentsValue, comment]
    comments.update(commentsValue)
  })
}

export function updateRole(id: number, role: 'admin' | 'user') {
  timed('users/updateRole', () => {
    usersValue = usersValue.slice()
    usersValue[id] = { ...usersValue[id], role }
    users.update(usersValue)
  })
}

export const nextCommentId = NUM_COMMENTS
