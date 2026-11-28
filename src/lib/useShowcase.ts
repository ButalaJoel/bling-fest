import { useEffect, useState } from 'react'
import { fetchShowcase, type Showcase } from './public'

// One request per page view, shared by every slider on the page.
let cache: Promise<Showcase | null> | null = null
export function useShowcase() {
  const [data, setData] = useState<Showcase | null>(null)
  useEffect(() => {
    cache ??= fetchShowcase().finally(() => { window.setTimeout(() => { cache = null }, 60_000) })
    let live = true
    cache.then((d) => { if (live) setData(d) })
    return () => { live = false }
  }, [])
  return data
}
