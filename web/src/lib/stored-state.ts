import { useSyncExternalStore } from 'react'

export interface StoredState<T> {
  name: string
  /** The current value, updated when it changes in this tab or (for localStorage) in another one */
  useValue: (userId: string) => T | null
  read: (userId: string) => T | null
  /** Works even when the page that uses the state is no longer open. */
  update: (userId: string, change: (current: T | null) => T | null) => void
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((listener) => listener())

function subscribe(listener: () => void) {
  if (listeners.size === 0) window.addEventListener('storage', notify)
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', notify)
  }
}

/** State kept for each user in this browser: until the tab closes in sessionStorage, or until it's cleared in localStorage. */
export function createStoredState<T>(name: string, area: 'sessionStorage' | 'localStorage'): StoredState<T> {
  // Remembers the last value with the text it came from, so it's only parsed again when the text changes.
  const cache = new Map<string, { text: string | null; value: T | null }>()
  const storedText = (key: string) => {
    try {
      return window[area].getItem(key)
    } catch {
      return null
    }
  }

  const read = (userId: string): T | null => {
    const key = `${name}:${userId}`
    const text = storedText(key)
    const known = cache.get(key)
    if (known?.text === text) return known.value
    let value: T | null = null
    try {
      value = JSON.parse(text ?? 'null') as T | null
    } catch {
      // Not something this app wrote
    }
    cache.set(key, { text, value })
    return value
  }

  return {
    name,
    read,
    useValue: (userId) => useSyncExternalStore(subscribe, () => read(userId)),
    update: (userId, change) => {
      const key = `${name}:${userId}`
      const current = read(userId)
      const value = change(current)
      if (value === current) return
      try {
        if (value === null) window[area].removeItem(key)
        else window[area].setItem(key, JSON.stringify(value))
      } catch {
        // Storage is full or blocked. The state still lasts until the page is refreshed.
      }
      cache.set(key, { text: storedText(key), value })
      notify()
    },
  }
}
