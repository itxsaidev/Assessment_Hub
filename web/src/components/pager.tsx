import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'

export const PAGE_SIZE = 25

/** The part of a list that one page shows, kept in range when the list gets shorter. */
export function pageOf<T>(items: T[], page: number) {
  const last = Math.max(0, Math.ceil(items.length / PAGE_SIZE) - 1)
  const current = Math.min(page, last)
  return { current, last, visible: items.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE) }
}

/** Hidden when everything fits on one page. */
export function Pager({ current, last, total, onChange }: { current: number; last: number; total: number; onChange: (page: number) => void }) {
  if (last === 0) return null
  return (
    <nav aria-label="Pages" className="flex items-center justify-between text-sm text-muted-foreground">
      <span className="tabular-nums">
        {current * PAGE_SIZE + 1} to {Math.min((current + 1) * PAGE_SIZE, total)} of {total.toLocaleString()}
      </span>
      <span className="flex gap-2">
        <Button variant="outline" size="icon" aria-label="Previous page" disabled={current === 0} onClick={() => onChange(current - 1)}>
          <ChevronLeftIcon />
        </Button>
        <Button variant="outline" size="icon" aria-label="Next page" disabled={current === last} onClick={() => onChange(current + 1)}>
          <ChevronRightIcon />
        </Button>
      </span>
    </nav>
  )
}
