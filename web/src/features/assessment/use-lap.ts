import { useCallback, useEffect, useRef } from 'react'

/** Measures time on screen, leaving out time spent in other tabs. Each call returns the milliseconds since the last one. */
export function useLap(onAway: (ms: number) => void) {
  const since = useRef(0)
  const away = useRef(onAway)
  useEffect(() => {
    away.current = onAway
  })
  const lap = useCallback(() => {
    const now = Date.now()
    const ms = now - since.current
    since.current = now
    return ms
  }, [])
  useEffect(() => {
    since.current = Date.now()
    const changed = () => {
      const ms = lap()
      if (document.hidden) away.current(ms)
    }
    document.addEventListener('visibilitychange', changed)
    return () => {
      document.removeEventListener('visibilitychange', changed)
      if (!document.hidden) away.current(lap())
    }
  }, [lap])
  return lap
}
