// Userland cache for derived data shared across components: the result is
// computed once per input object and reused by every component that reads
// the same object. This is the `weakMemo` helper the PR description suggests
// in place of a shared memoized selector.
export function weakMemo<K extends object, R>(fn: (key: K) => R): (key: K) => R {
  const cache = new WeakMap<K, R>()
  return (key) => {
    let value = cache.get(key)
    if (value === undefined) {
      value = fn(key)
      cache.set(key, value)
    }
    return value
  }
}
