import { cn } from '@/lib/utils'

/** Filter buttons that show how many items each one matches. */
export function CountFilter<T>({ label, filters, items, value, onChange }: {
  label: string
  filters: Record<string, { label: string; test: (item: T) => boolean }>
  items: T[]
  value: string
  onChange: (value: string) => void
}) {
  const current = Object.hasOwn(filters, value) ? value : ''
  const choices = [
    { key: '', text: 'All', count: items.length },
    ...Object.entries(filters).map(([key, filter]) => ({ key, text: filter.label, count: items.filter(filter.test).length })),
  ]
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {choices.map(({ key, text, count }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === current}
          onClick={() => onChange(key)}
          className={cn(
            'h-9 rounded-full border px-3.5 text-sm outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50',
            key === current ? 'border-primary bg-primary text-primary-foreground shadow-sm shadow-primary/25' : 'bg-card hover:border-primary/35 hover:bg-accent',
          )}
        >
          {text} <span className={cn('ml-0.5 tabular-nums', key !== current && 'text-muted-foreground')}>{count.toLocaleString()}</span>
        </button>
      ))}
    </div>
  )
}
