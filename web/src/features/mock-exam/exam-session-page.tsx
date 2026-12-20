import { useCallback } from 'react'
import { Navigate } from 'react-router'
import { useUser } from '@/auth/auth-context'
import { ErrorState } from '@/components/states'
import { finishExam, secondsLeft, toExamRecord } from '@/domain/exam'
import { updateSession } from '@/domain/session'
import type { SessionAction } from '@/domain/session'
import { examStore, isInProgress } from '@/features/assessment/store'
import { useQuestions } from '@/features/question-bank/queries'
import { ExamView } from './exam-view'
import { leaveFullScreen } from './full-screen'

/** The exam in progress. It fills the window, without the app's menu. */
export default function ExamSessionPage() {
  const userId = useUser().id
  const questions = useQuestions()
  const exam = examStore.useValue(userId)

  const dispatch = useCallback(
    (action: SessionAction) =>
      examStore.update(userId, (current) => {
        // Time's up: the exam is about to end itself, so an answer chosen now is too late.
        if (!isInProgress(current) || (action.type === 'select' && secondsLeft(current.session) === 0)) return current
        return { ...current, session: updateSession(current.session, action) }
      }),
    [userId],
  )

  if (!isInProgress(exam)) return <Navigate to="/exam" replace />
  if (!questions.data) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background" aria-busy={questions.isPending}>
        {questions.isPending ? (
          <p className="text-sm text-muted-foreground" role="status">Loading your exam…</p>
        ) : (
          <div>
            <ErrorState title="Your exam didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
            <p className="px-6 text-center text-sm text-muted-foreground">Your answers are safe in this browser. The clock is still running.</p>
          </div>
        )}
      </main>
    )
  }

  const byId = new Map(questions.data.map((question) => [question.QuestionID, question]))
  // A question deleted from the bank part-way through drops out.
  const asked = exam.session.questionIds.flatMap((id) => byId.get(id) ?? [])

  // The record is made once, whichever comes first: the button, the clock or another tab. ExamGuard then saves it.
  const finish = (questionId: string, ms: number) => {
    examStore.update(userId, (current) => {
      if (!isInProgress(current)) return current
      const session = finishExam(current.session, questionId, ms)
      return { ...current, session, record: toExamRecord(session, asked) }
    })
    leaveFullScreen()
  }
  return <ExamView session={exam.session} questions={asked} dispatch={dispatch} onFinish={finish} />
}
