export interface DetailData {
  id: number
  lines: string[]
}

type Tracked<T> = Promise<T> & { status?: 'fulfilled'; value?: T }

export const LOAD_MS = 30
const CACHE_SIZE = 10
const LINES = 200

// A small promise cache. Resolved promises carry React's status fields so
// use() reads a cached entry without suspending. Old entries are evicted, so
// the scenario keeps a mix of cache hits and loads.
const cache = new Map<number, Tracked<DetailData>>()

export function loadDetail(id: number): Tracked<DetailData> {
  const hit = cache.get(id)
  if (hit) {
    cache.delete(id)
    cache.set(id, hit)
    return hit
  }
  const promise: Tracked<DetailData> = new Promise<DetailData>((resolve) => {
    setTimeout(() => {
      const lines = []
      for (let i = 0; i < LINES; i++) lines.push(`Detail ${id} line ${i}`)
      const value = { id, lines }
      promise.status = 'fulfilled'
      promise.value = value
      resolve(value)
    }, LOAD_MS)
  })
  cache.set(id, promise)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
  return promise
}
