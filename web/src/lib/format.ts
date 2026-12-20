const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const shortDate = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
const dateTime = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })

export const formatDate = (iso: string) => (iso ? date.format(new Date(iso)) : '')
export const formatShortDate = (iso: string) => (iso ? shortDate.format(new Date(iso)) : '')
export const formatDateTime = (iso: string) => (iso ? dateTime.format(new Date(iso)) : '')
export const formatPercent = (value: number) => `${Math.round(value)}%`

/** 45 -> "45s", 150 -> "3m", 5400 -> "1h 30m" */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.round(seconds)}s`
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const rest = minutes % 60
  return rest ? `${Math.floor(minutes / 60)}h ${rest}m` : `${minutes / 60}h`
}

export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString()} ${count === 1 ? one : many}`
