import type { ReactNode } from 'react'
import { ArrowLeftIcon, RotateCcwIcon } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { Attempt } from '@/domain/assessment'
import { recallAssessment, resultOf, typeNote } from '@/domain/history'
import { isReadyForAssessment } from '@/domain/question'
import { outcomeOf } from '@/domain/session'
import { AnswerList } from '@/features/assessment/answer-list'
import { Performance } from '@/features/assessment/performance'
import { useAnswers, useAttempts } from '@/features/assessment/queries'
import { ScoreCard } from '@/features/assessment/score-card'
import { usePractise } from '@/features/assessment/use-practise'
import { useQuestions } from '@/features/question-bank/queries'
import { formatDateTime, plural } from '@/lib/format'

/** One of the user's completed assessments. Someone else's ID finds nothing, because only the user's own are ever kept. */
export default function AttemptPage() {
  const { id } = useParams()
  const attempts = useAttempts()
  const attempt = attempts.data?.find((each) => each.AssessmentID === id && each.Status === 'Completed')

  if (attempts.isPending) return <PageSkeleton label="Loading this assessment" blocks={['h-64', 'h-96']} />
  return (
    <div className="space-y-6">
      <Link to="/history" className="inline-flex items-center gap-1.5 rounded-sm text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
        <ArrowLeftIcon className="size-4" aria-hidden /> All assessments
      </Link>
      {attempt ? (
        <Review attempt={attempt} />
      ) : (
        <Card>
          {attempts.data ? (
            <EmptyState title="This assessment isn’t in your history" action={<Button asChild><Link to="/history">See your history</Link></Button>}>
              The link may be wrong, or the assessment belongs to someone else.
            </EmptyState>
          ) : (
            <ErrorState title="This assessment didn’t load" error={attempts.error} onRetry={() => void attempts.refetch()} />
          )}
        </Card>
      )}
    </div>
  )
}

function Review({ attempt }: { attempt: Attempt }) {
  const answers = useAnswers([attempt.AssessmentID])
  const questions = useQuestions()
  const { practise, dialog } = usePractise()
  const result = resultOf(attempt)
  const page = (body: ReactNode, actions?: ReactNode) => (
    <div className="space-y-8">
      <PageHeader title={attempt.AssessmentName} actions={actions}>
        {[typeNote(attempt), formatDateTime(attempt.CompletedAt || attempt.StartedAt)].filter(Boolean).join(', ')}
      </PageHeader>
      <ScoreCard result={result} seconds={attempt.TimeTaken} />
      {body}
    </div>
  )

  if (answers.isPending || questions.isPending) return page(<PageSkeleton label="Loading your answers" />)
  if (!answers.data || !questions.data) {
    const failed = answers.data ? questions : answers
    return page(
      <Card>
        <ErrorState
          title="Your answers didn’t load"
          error={failed.error ?? new Error('Something went wrong.')}
          onRetry={() => {
            if (!answers.data) void answers.refetch()
            if (!questions.data) void questions.refetch()
          }}
        />
      </Card>,
    )
  }

  const { session, questions: asked, missing } = recallAssessment(attempt, answers.data, questions.data)
  const wrong = new Set(asked.filter((question) => outcomeOf(session, question) === 'incorrect').map((question) => question.QuestionID))
  const again = questions.data.filter((question) => wrong.has(question.QuestionID) && isReadyForAssessment(question))
  return page(
    <>
      <Performance session={session} questions={asked} result={result} isExam={attempt.AssessmentMode === 'Full Mock Exam'} />
      <div className="space-y-4">
        <AnswerList session={session} questions={asked} />
        <p className="max-w-prose text-xs text-pretty text-muted-foreground">
          Questions, answers and explanations are shown as they were that day. The wording of the options comes from the question bank as it is now.
          {missing > 0 && ` ${plural(missing, 'unanswered question')} ${missing === 1 ? 'isn’t' : 'aren’t'} listed because ${missing === 1 ? 'it was' : 'they were'} deleted since.`}
        </p>
      </div>
      {dialog}
    </>,
    again.length > 0 && (
      <Button size="lg" onClick={() => practise(again)}>
        <RotateCcwIcon /> Practise {again.length.toLocaleString()} incorrect
      </Button>
    ),
  )
}
