import { Link, Navigate } from 'react-router'
import { useUser } from '@/auth/auth-context'
import { PageHeader } from '@/components/page-header'
import { EmptyState, ErrorState, PageSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { EXAM } from '@/domain/exam'
import { isReadyForAssessment } from '@/domain/question'
import type { Question } from '@/domain/question'
import { pickQuestions } from '@/domain/session'
import { examStore, isInProgress, newAssessment } from '@/features/assessment/store'
import { useSaveAssessment } from '@/features/assessment/use-save-assessment'
import { usePreferences } from '@/features/profile/preferences'
import { useQuestions } from '@/features/question-bank/queries'
import { plural } from '@/lib/format'
import { ExamResults } from './exam-results'
import { enterFullScreen } from './full-screen'

/** Instructions before an exam, and results after it. The exam itself is in exam-session-page.tsx. */
export default function ExamPage() {
  const userId = useUser().id
  const { fullScreenExam } = usePreferences(userId)
  const questions = useQuestions()
  const exam = examStore.useValue(userId)
  const { save, ...saving } = useSaveAssessment(examStore)

  if (isInProgress(exam)) return <Navigate to="/exam/session" replace />
  if (questions.isPending) {
    return <PageSkeleton label="Loading questions" blocks={['h-112']} />
  }
  if (!questions.data) {
    return (
      <div className="space-y-6">
        <PageHeader title="Mock exam" />
        <Card>
          <ErrorState title="The questions didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
        </Card>
      </div>
    )
  }

  if (exam?.record) {
    const { record, session, saved = false } = exam
    const byId = new Map(questions.data.map((question) => [question.QuestionID, question]))
    return (
      <ExamResults
        session={session}
        questions={session.questionIds.flatMap((id) => byId.get(id) ?? [])}
        saved={saved}
        {...saving}
        onSave={() => save(record)}
        onNew={() => {
          window.scrollTo({ top: 0 })
          examStore.update(userId, () => null)
        }}
      />
    )
  }

  const start = (ready: Question[]) => {
    if (fullScreenExam) enterFullScreen()
    // Never replaces an exam that's already there, so a double-click or a second tab can't restart the clock.
    examStore.update(userId, (current) => current ?? newAssessment('Mock exam', pickQuestions(ready, EXAM.questions)))
  }
  return <Instructions ready={questions.data.filter(isReadyForAssessment)} onStart={start} />
}

const RULES = [
  ['The clock doesn’t stop', `You have ${EXAM.minutes} minutes from the moment you select Start exam. Refreshing or closing the page doesn’t pause it. You’re warned when ${EXAM.warnings.join(' and ')} minutes remain.`],
  ['Move around freely', 'Answer in any order, go back, change answers, and mark questions to look at again. Your answers are kept in this browser as you go.'],
  ['Choose every correct option', 'Some questions have more than one correct answer. You get the mark only if you choose all of them and nothing else.'],
  ['Answer everything', 'An unanswered question scores the same as an incorrect one.'],
  ['Answers come at the end', 'You see the correct answers and explanations after you submit. The rest of the app is closed until then.'],
  ['The result is saved', `The exam ends when you submit it, or by itself after ${EXAM.minutes} minutes. Either way it counts on your dashboard.`],
]

function Instructions({ ready, onStart }: { ready: Question[]; onStart: (ready: Question[]) => void }) {
  const missing = EXAM.questions - ready.length
  return (
    <div className="space-y-6">
      <PageHeader title="Mock exam">{EXAM.title}</PageHeader>
      <Card className="gap-0 py-0">
        <div className="p-6 sm:p-8">
          <p className="text-2xl font-semibold tracking-tight">{EXAM.questions} questions, {EXAM.minutes} minutes</p>
          <dl className="mt-6 grid gap-x-12 gap-y-6 sm:grid-cols-2">
            {RULES.map(([term, detail]) => (
              <div key={term}>
                <dt className="text-sm font-medium">{term}</dt>
                <dd className="mt-1 text-sm text-pretty text-muted-foreground">{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="border-t bg-muted/40">
          {missing > 0 ? (
            <EmptyState
              className="py-10"
              title={`${plural(missing, 'more question')} needed before you can start`}
              action={<Button asChild size="lg"><Link to="/questions">Open the question bank</Link></Button>}
            >
              The exam uses {EXAM.questions} questions, and {ready.length} {ready.length === 1 ? 'is' : 'are'} ready. A question is ready when it’s active, complete and doesn’t need review.
            </EmptyState>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:px-8">
              <p className="text-sm text-muted-foreground">The clock starts when you select Start exam.</p>
              <Button size="lg" onClick={() => onStart(ready)}>Start exam</Button>
            </div>
          )}
        </div>
      </Card>
      <p className="text-xs text-muted-foreground">This is a practice exam. It isn’t made or endorsed by Microsoft.</p>
    </div>
  )
}
