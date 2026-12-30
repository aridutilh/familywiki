import { cache } from 'react'

/**
 * A cache that outlives the request. Content is fixed for the life of a deployment, so in production the
 * work (every article, the tree, the timeline) is built once per server instance and kept, keyed by its arguments:
 * pass everything the result depends on. In development it is React's
 * per-request cache, so edited files show on the next reload.
 */
export function lasting<A extends string[], R>(fn: (...args: A) => R): (...args: A) => R {
  if (process.env.NODE_ENV !== 'production') return cache(fn)
  const kept = new Map<string, R>()
  return (...args: A) => {
    const key = args.join('\u0000')
    if (!kept.has(key)) kept.set(key, fn(...args))
    return kept.get(key) as R
  }
}
