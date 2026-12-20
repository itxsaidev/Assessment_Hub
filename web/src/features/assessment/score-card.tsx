import { useEffect } from 'react'
import { CircleCheckIcon, LoaderCircleIcon } from 'lucide-react'
import { signIn } from '@/auth/auth-client'
import { AuthRequiredError } from '@/auth/types'
import { ScoreRing } from '@/components/score-ring'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { Result } from '@/domain/session'
import { formatDuration, formatPercent } from '@/lib/format'

export interface SaveState {
  saved: boolean
  isSaving: boolean
  isOffline: boolean
  error: Error | null
  onSave: () => void
}

interface ScoreCardProps {
  result: Result
  seconds: number
  /** Leave out for an assessment that came from SharePoint */
  save?: SaveState
}

/** The score, its figures, and whether SharePoint has them. */
export function ScoreCard({ result, seconds, save }: ScoreCardProps) {
  const figures = [
    ['Total questions', result.total.toLocaleString()],
    ['Accuracy', formatPercent(result.accuracy)],
    ['Correct', result.correct.toLocaleString()],
    ['Incorrect', result.incorrect.toLocaleString()],
    ['Not answered', result.unanswered.toLocaleString()],
    ['Time', formatDuration(seconds)],
  ]
  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col items-center gap-x-10 gap-y-7 p-6 sm:flex-row sm:p-8">
        <ScoreRing value={result.score} label="Score" className="size-40 text-primary" />
        <div className="w-full min-w-0 flex-1">
          <p className="text-center text-lg font-semibold tracking-tight text-balance sm:text-left">{result.correct} of {result.total} questions correct</p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3">
            {figures.map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse justify-end">
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="text-xl font-semibold tracking-tight tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      {save && <SaveStatus {...save} />}
    </Card>
  )
}

function SaveStatus({ saved, isSaving, isOffline, error, onSave }: SaveState) {
  // Leaving now could interrupt the save. Signing in again doesn't lose anything, so that needs no warning.
  const atRisk = !saved && !(error instanceof AuthRequiredError)
  useEffect(() => {
    if (!atRisk) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [atRisk])

  const failed = !saved && !isSaving
  return (
    <div role={failed ? 'alert' : 'status'} className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-5 py-3.5 text-sm sm:px-7">
      {saved ? (
        <span className="flex items-center gap-2"><CircleCheckIcon className="size-4 text-success" aria-hidden /> Saved to your results</span>
      ) : isSaving ? (
        <span className="flex items-center gap-2 text-muted-foreground">
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden />
          {isOffline ? 'You’re offline. Your results will save when you reconnect.' : 'Saving your results…'}
        </span>
      ) : (
        <>
          <span className="min-w-0 flex-1">
            <span className="font-medium text-destructive">Your results aren’t saved.</span> {error?.message}
          </span>
          {error instanceof AuthRequiredError ? (
            <Button onClick={() => void signIn()}>Sign in again</Button>
          ) : (
            <Button variant="outline" onClick={onSave}>Save again</Button>
          )}
        </>
      )}
    </div>
  )
}
