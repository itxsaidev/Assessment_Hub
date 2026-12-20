import { useState } from 'react'
import { RotateCcwIcon } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import type { Question } from '@/domain/question'
import { outcomeOf, scoreSession } from '@/domain/session'
import type { Session } from '@/domain/session'
import { AnswerList } from '@/features/assessment/answer-list'
import { ConfirmDiscard } from '@/features/assessment/confirm-discard'
import { ScoreCard } from '@/features/assessment/score-card'
import type { SaveState } from '@/features/assessment/score-card'

interface PracticeResultsProps extends SaveState {
  name: string
  session: Session
  questions: Question[]
  onRetry: (questions: Question[]) => void
  onNew: () => void
}

export function PracticeResults({ name, session, questions, onRetry, onNew, ...save }: PracticeResultsProps) {
  const [leaving, setLeaving] = useState<() => void>()
  const wrong = questions.filter((question) => outcomeOf(session, question) === 'incorrect')
  /** Moving on replaces this practice, so ask first if SharePoint doesn't have it. */
  const leave = (action: () => void) => (save.saved ? action() : setLeaving(() => action))

  return (
    <div className="space-y-8">
      <PageHeader
        title="Practice results"
        focus
        actions={
          <>
            <Button variant={wrong.length > 0 ? 'outline' : 'default'} size="lg" disabled={save.isSaving} onClick={() => leave(onNew)}>New practice</Button>
            {wrong.length > 0 && (
              <Button size="lg" disabled={save.isSaving} onClick={() => leave(() => onRetry(wrong))}>
                <RotateCcwIcon /> Retry {wrong.length.toLocaleString()} incorrect
              </Button>
            )}
          </>
        }
      >
        {name}
      </PageHeader>
      <ScoreCard result={scoreSession(session, questions)} seconds={session.ms / 1000} save={save} />
      <AnswerList session={session} questions={questions} />
      <ConfirmDiscard
        title="Continue without saving?"
        description="These results aren’t in SharePoint yet. Starting another practice discards them."
        confirm="Discard results"
        action={leaving}
        onClose={() => setLeaving(undefined)}
      />
    </div>
  )
}
