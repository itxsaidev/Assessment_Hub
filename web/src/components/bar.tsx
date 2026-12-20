import type { ReactNode } from 'react'

/** One labelled horizontal bar. `share` is 0 to 1 of the full track. */
export function Bar({ label, value, share, title }: { label: string; value: ReactNode; share: number; title?: string }) {
  return (
    <li title={title}>
      <div className="flex justify-between gap-4 text-sm">
        <span>{label}</span>
        <span className="font-medium tabular-nums">{value}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-chart-1/15">
        <div className="h-full origin-left animate-grow rounded-full bg-chart-1" style={{ width: `${share * 100}%` }} />
      </div>
    </li>
  )
}
