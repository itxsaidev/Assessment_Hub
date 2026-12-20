import { useState } from 'react'
import { RotateCcwIcon } from 'lucide-react'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import type { Question } from '@/domain/question'
import { outcomeOf, scoreSession } from '@/domain/session'
import type { Session } from '@/domain/session'
import { AnswerList } from '@/features/assessment/answer-list'
import { ConfirmDiscard } from '@/features/assessment/confirm-discard'
import { Performance } from '@/features/assessment/performance'
import { ScoreCard } from '@/features/assessment/score-card'
import type { SaveState } from '@/features/assessment/score-card'
import { usePractise } from '@/features/assessment/use-practise'
import { formatDateTime } from '@/lib/format'

interface ExamResultsProps extends SaveState {
  session: Session
  questions: Question[]
  onNew: () => void
}

export function ExamResults({ session, questions, onNew, ...save }: ExamResultsProps) {
  const [discarding, setDiscarding] = useState<() => void>()
  const { practise, dialog } = usePractise()
  const result = scoreSession(session, questions)
  const wrong = questions.filter((question) => outcomeOf(session, question) === 'incorrect')

  return (
    <div className="space-y-8">
      <PageHeader
        title="Mock exam results"
        focus
        actions={
          <>
            <Button
              variant={wrong.length > 0 ? 'outline' : 'default'}
              size="lg"
              disabled={save.isSaving}
              onClick={() => (save.saved ? onNew() : setDiscarding(() => onNew))}
            >
              New exam
            </Button>
            {wrong.length > 0 && (
              <Button size="lg" onClick={() => practise(wrong)}>
                <RotateCcwIcon /> Practise {wrong.length.toLocaleString()} incorrect
              </Button>
            )}
          </>
        }
      >
        {formatDateTime(session.completedAt ?? '')}
      </PageHeader>

      <ScoreCard result={result} seconds={session.ms / 1000} save={save} />
      <Performance session={session} questions={questions} result={result} isExam />
      <AnswerList session={session} questions={questions} />

      <ConfirmDiscard
        title="Discard this exam?"
        description="Its results aren’t in SharePoint yet. Starting a new exam discards them."
        confirm="Discard results"
        action={discarding}
        onClose={() => setDiscarding(undefined)}
      />
      {dialog}
    </div>
  )
}
