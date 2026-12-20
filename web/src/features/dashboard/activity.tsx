import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import type { Attempt } from '@/domain/assessment'
import { formatShortDate, plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { recentActivity } from './stats'

const DAYS = 14

/** Questions answered on each of the last 14 days. */
export function Activity({ attempts }: { attempts: Attempt[] }) {
  const days = recentActivity(attempts, DAYS).map(({ date, answered }) => ({ key: date.getTime(), label: formatShortDate(date.toISOString()), answered }))
  const total = days.reduce((sum, day) => sum + day.answered, 0)
  const active = days.filter((day) => day.answered > 0).length
  const most = Math.max(1, ...days.map((day) => day.answered))
  return (
    <Card>
      <CardHeader>
        <CardTitle>Recent activity</CardTitle>
        <CardDescription>
          {total === 0 ? `Nothing in the last ${DAYS} days` : `${plural(total, 'question')} answered on ${plural(active, 'day')} in the last ${DAYS} days`}
        </CardDescription>
      </CardHeader>
      <CardContent className="mt-auto">
        <ol className="flex h-40 items-end gap-1" aria-label="Questions answered each day">
          {days.map(({ key, label, answered }, index) => (
            <li key={key} className="group relative flex h-full flex-1 flex-col justify-end">
              <span className="sr-only">{label}: {answered}</span>
              <span
                aria-hidden
                className={cn(
                  'pointer-events-none absolute -top-2 z-10 rounded-lg border bg-popover px-2.5 py-1.5 text-xs whitespace-nowrap text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100',
                  index < DAYS / 2 ? 'left-0' : 'right-0',
                )}
              >
                <span className="font-semibold tabular-nums">{answered}</span> on {label}
              </span>
              {answered > 0 ? (
                <span
                  aria-hidden
                  className="min-h-1 origin-bottom animate-rise rounded-t bg-chart-1 transition-opacity group-hover:opacity-80"
                  style={{ height: `${(answered / most) * 80}%`, animationDelay: `${index * 25}ms` }}
                />
              ) : (
                <span aria-hidden className="h-1 rounded bg-chart-1/15" />
              )}
            </li>
          ))}
        </ol>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground" aria-hidden>
          <span>{days[0].label}</span>
          <span>Today</span>
        </div>
      </CardContent>
    </Card>
  )
}
