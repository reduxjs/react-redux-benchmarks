// Store analog of the RTK Query cache in ../api.ts.
//
// RTK Query                           here
// ---------------------------------   ------------------------------------------
// queries[queryCacheKey]              `cache`: Map<queryKey, Store<QueryState>>
// useXQuery(arg) subscribe + initiate query(endpoint, arg): creates the entry and
//                                     starts the fetch the first time a key is read;
//                                     the component reads it with use()
// selectFromResult                    none: the component reads the entry and the
//                                     compiler memoizes what it derives
// providesTags / invalidateTags       `tagsFor` + invalidateTags(): refetch every
//                                     entry whose tags match
// invalidationBehavior: 'delayed'     invalidations wait until no request is in
//                                     flight, then flush
// copyWithStructuralSharing           structuralShare(): a refetch that returns
//                                     equal data keeps the old references
// updateQueryData (optimistic patch)  a direct update of the comments entry
//
// The fake endpoints, data and 20-80ms delay are ../fakeData.ts and the same
// randomDelay as ../api.ts.
//
// Dispatch accounting matches the Redux run, where the RTK Query middleware
// sits outside the timing middleware: every pending, fulfilled, optimistic
// patch and invalidation is its own top-level dispatch, and refetches start
// after the dispatch that triggered them returns. (RTK Query's internal
// subscription bookkeeping actions have no analog and aren't counted.)
import { unstable_createStore as createStore } from 'react'
import type { ReactStore } from 'react'
import { timed } from '../../../common/store-harness'
import {
  generatePosts,
  generateUser,
  generateComments,
  type Post,
  type User,
  type Comment,
} from '../fakeData'

export interface QueryState<T> {
  data: T | undefined
  isFetching: boolean
}

type Endpoint = 'getPosts' | 'getUser' | 'getComments'
type Tag = { type: 'Post' | 'User' | 'Comment'; id?: string | number }

const randomDelay = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 20 + Math.random() * 60))

const fetchers: Record<Endpoint, (arg: number) => unknown> = {
  getPosts: (page) => generatePosts(page, 20),
  getUser: (userId) => generateUser(userId),
  getComments: (postId) => generateComments(postId, 5),
}

function tagsFor(endpoint: Endpoint, arg: number, data: any): Tag[] {
  switch (endpoint) {
    case 'getPosts':
      return data
        ? [
            ...(data as Post[]).map(({ id }) => ({ type: 'Post' as const, id })),
            { type: 'Post', id: `LIST-${arg}` },
            { type: 'Post' },
          ]
        : [{ type: 'Post' }]
    case 'getUser':
      return [{ type: 'User', id: arg }]
    case 'getComments':
      return data
        ? [
            ...(data as Comment[]).map(({ id }) => ({
              type: 'Comment' as const,
              id,
            })),
            { type: 'Comment', id: `post-${arg}` },
          ]
        : [{ type: 'Comment', id: `post-${arg}` }]
  }
}

interface Entry {
  endpoint: Endpoint
  arg: number
  store: ReactStore<QueryState<any>>
  state: QueryState<any>
  inFlight: boolean
  refetchWhenSettled: boolean
  tags: Tag[]
}

const cache = new Map<string, Entry>()
let pendingRequests = 0
let pendingTags: Tag[] = []

function set(entry: Entry, state: QueryState<any>) {
  entry.state = state
  entry.store.update(state)
}

function structuralShare(prev: any, next: any): any {
  if (prev === next) return prev
  if (Array.isArray(prev) && Array.isArray(next)) {
    let same = prev.length === next.length
    const out = next.map((v, i) => {
      const shared = structuralShare(prev[i], v)
      if (shared !== prev[i]) same = false
      return shared
    })
    return same ? prev : out
  }
  if (
    prev && next && typeof prev === 'object' && typeof next === 'object' &&
    !Array.isArray(prev) && !Array.isArray(next)
  ) {
    const keys = Object.keys(next)
    let same = keys.length === Object.keys(prev).length
    const out: any = {}
    for (const k of keys) {
      out[k] = structuralShare(prev[k], next[k])
      if (out[k] !== prev[k]) same = false
    }
    return same ? prev : out
  }
  return next
}

function startFetch(entry: Entry) {
  timed(`${entry.endpoint}/pending`, () => {
    entry.inFlight = true
    pendingRequests++
    if (entry.state.isFetching === false) {
      set(entry, { data: entry.state.data, isFetching: true })
    }
  })
  randomDelay().then(() => {
    timed(`${entry.endpoint}/fulfilled`, () => {
      const data = structuralShare(
        entry.state.data,
        fetchers[entry.endpoint](entry.arg),
      )
      set(entry, { data, isFetching: false })
      entry.tags = tagsFor(entry.endpoint, entry.arg, data)
      entry.inFlight = false
      pendingRequests--
    })
    settled(entry)
  })
}

function settled(entry: Entry) {
  if (entry.refetchWhenSettled) {
    entry.refetchWhenSettled = false
    startFetch(entry)
  }
  flushInvalidations()
}

function flushInvalidations() {
  if (pendingRequests > 0 || pendingTags.length === 0) return
  const tags = pendingTags
  pendingTags = []
  for (const entry of cache.values()) {
    const matched = entry.tags.some((provided) =>
      tags.some(
        (tag) =>
          tag.type === provided.type &&
          (tag.id === undefined || tag.id === provided.id),
      ),
    )
    if (!matched) continue
    if (entry.inFlight) entry.refetchWhenSettled = true
    else startFetch(entry)
  }
}

export function invalidateTags(tags: Tag[]) {
  timed('api/invalidateTags', () => {
    pendingTags.push(...tags)
  })
  flushInvalidations()
}

export function query<T>(endpoint: Endpoint, arg: number): ReactStore<QueryState<T>> {
  const key = `${endpoint}(${arg})`
  let entry = cache.get(key)
  if (!entry) {
    // First read of this key: create the entry already marked fetching (the
    // state the RTK Query hook reports on its first render) and start the
    // request from a task, like the hook's subscribe effect does.
    const state: QueryState<T> = { data: undefined, isFetching: true }
    const created: Entry = {
      endpoint,
      arg,
      store: createStore(state),
      state,
      inFlight: false,
      refetchWhenSettled: false,
      tags: tagsFor(endpoint, arg, undefined),
    }
    entry = created
    cache.set(key, created)
    setTimeout(() => startFetch(created), 0)
  }
  return entry.store
}

export const getPosts = (page: number) => query<Post[]>('getPosts', page)
export const getUser = (userId: number) => query<User>('getUser', userId)
export const getComments = (postId: number) =>
  query<Comment[]>('getComments', postId)

// addComment: optimistic patch of the comments entry, a fake request, then
// invalidation of `Comment post-<id>`. The fake server keeps nothing, so the
// refetch drops the optimistic comment, as in the Redux scenario.
export function addComment(postId: number, text: string) {
  timed('addComment/pending', () => {
    pendingRequests++
  })
  timed('getComments/updateQueryData', () => {
    const newComment: Comment = {
      id: Date.now(),
      postId,
      userId: Math.floor(Math.random() * 80),
      text,
    }
    const entry = cache.get(`getComments(${postId})`)
    if (entry && entry.state.data) {
      set(entry, {
        data: [...entry.state.data, newComment],
        isFetching: entry.state.isFetching,
      })
    }
  })
  randomDelay().then(() => {
    timed('addComment/fulfilled', () => {
      pendingRequests--
      pendingTags.push({ type: 'Comment', id: `post-${postId}` })
    })
    flushInvalidations()
  })
}
