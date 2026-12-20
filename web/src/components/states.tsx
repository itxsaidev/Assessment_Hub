import type { ReactNode } from 'react'
import { signIn } from '@/auth/auth-client'
import { AuthRequiredError } from '@/auth/types'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

interface StateProps {
  title: string
  children: ReactNode
  action?: ReactNode
  className?: string
  art?: 'sheet' | 'problem'
  /** Use h1 when this is the whole page */
  heading?: 'h1' | 'h2'
}

/** An answer sheet: ticked for “nothing here yet”, with a warning for “something went wrong”. */
function Art({ kind }: { kind: 'sheet' | 'problem' }) {
  const rows = [26, 42, 58]
  return (
    <svg viewBox="0 0 120 88" className="mb-5 h-22 w-30" fill="none" aria-hidden>
      <rect x="24" y="12" width="58" height="72" rx="7" className="fill-primary/10" transform="rotate(-9 53 48)" />
      <rect x="34" y="6" width="60" height="76" rx="7" className="fill-card stroke-primary/30" strokeWidth="1.5" />
      {rows.map((y, index) => (
        <g key={y}>
          <circle cx="46" cy={y} r="4.5" className={index === 1 && kind === 'sheet' ? 'fill-primary' : 'stroke-primary/35'} strokeWidth="1.5" />
          <rect x="56" y={y - 2.5} width={index === 2 ? 18 : 28} height="5" rx="2.5" className={index === 1 && kind === 'sheet' ? 'fill-primary/45' : 'fill-primary/15'} />
        </g>
      ))}
      {kind === 'problem' && (
        <g>
          <circle cx="92" cy="66" r="15" className="fill-destructive stroke-card" strokeWidth="4" />
          <path d="M92 58.5v8.5M92 72.5v.01" className="stroke-card" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  )
}

export function EmptyState({ title, children, action, className, art = 'sheet', heading: Heading = 'h2' }: StateProps) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <Art kind={art} />
      <Heading className="text-base font-semibold text-balance">{title}</Heading>
      <p className="mt-1.5 max-w-md text-sm text-pretty text-muted-foreground">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}

export function ErrorState({ title, error, onRetry }: { title: string; error: Error; onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        art="problem"
        title={title}
        action={
          error instanceof AuthRequiredError ? (
            <Button onClick={() => void signIn()}>Sign in again</Button>
          ) : (
            <Button variant="outline" onClick={onRetry}>
              Try again
            </Button>
          )
        }
      >
        {error.message}
      </EmptyState>
    </div>
  )
}

/** Holds the place of a page while it loads: a heading, then blocks with the heights given. */
export function PageSkeleton({ label = 'Loading', blocks = ['h-72'] }: { label?: string; blocks?: string[] }) {
  return (
    <div className="space-y-6" aria-busy="true" aria-label={label} role="status">
      <Skeleton className="h-10 w-64 max-w-full" />
      {blocks.map((height, index) => (
        <Skeleton key={index} className={cn('w-full rounded-2xl', height)} />
      ))}
    </div>
  )
}
