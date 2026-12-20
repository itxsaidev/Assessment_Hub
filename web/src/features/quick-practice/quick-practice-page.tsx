import { useCallback } from 'react'
import { useUser } from '@/auth/auth-context'
import { PageHeader } from '@/components/page-header'
import { ErrorState, PageSkeleton } from '@/components/states'
import { Card } from '@/components/ui/card'
import { isReadyForAssessment } from '@/domain/question'
import type { Question } from '@/domain/question'
import { pickQuestions, toRecord, updateSession } from '@/domain/session'
import type { SessionAction } from '@/domain/session'
import { newAssessment, practiceStore, RETRY_NAME } from '@/features/assessment/store'
import { useSaveAssessment } from '@/features/assessment/use-save-assessment'
import { useQuestions } from '@/features/question-bank/queries'
import { PracticeResults } from './practice-results'
import { PracticeSession } from './practice-session'
import { PracticeSetup } from './practice-setup'

const NAME = 'Quick practice'

export default function QuickPracticePage() {
  const userId = useUser().id
  const questions = useQuestions()
  const practice = practiceStore.useValue(userId)
  const { save, ...saving } = useSaveAssessment(practiceStore)

  const dispatch = useCallback(
    (action: SessionAction) =>
      practiceStore.update(userId, (current) => current && { ...current, session: updateSession(current.session, action) }),
    [userId],
  )
  const start = (chosen: Question[], name: string, domains?: string[]) => {
    window.scrollTo({ top: 0 })
    practiceStore.update(userId, () => newAssessment(name, chosen, domains))
  }
  const clear = () => practiceStore.update(userId, () => null)

  if (questions.isPending) return <PageSkeleton label="Loading questions" blocks={['h-112']} />
  if (!questions.data) {
    return (
      <div className="space-y-6">
        <PageHeader title={NAME} />
        <Card>
          <ErrorState title="The questions didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
        </Card>
      </div>
    )
  }

  const byId = new Map(questions.data.map((question) => [question.QuestionID, question]))
  // A question deleted from the bank part-way through simply drops out.
  const asked = practice?.session.questionIds.flatMap((id) => byId.get(id) ?? []) ?? []
  if (!practice || asked.length === 0) {
    return (
      <PracticeSetup
        ready={questions.data.filter(isReadyForAssessment)}
        onStart={(chosen, domain) => (domain ? start(chosen, `${NAME}: ${domain}`, [domain]) : start(chosen, NAME))}
      />
    )
  }

  const { name, session, domains, record, saved = false } = practice
  if (record) {
    return (
      <PracticeResults
        key={session.assessmentId}
        name={name}
        session={session}
        questions={asked}
        saved={saved}
        {...saving}
        onSave={() => save(record)}
        onRetry={(wrong) => start(pickQuestions(wrong, wrong.length), RETRY_NAME)}
        onNew={clear}
      />
    )
  }

  const finish = (id: string, ms: number) => {
    const finished = updateSession(session, { type: 'finish', id, at: new Date().toISOString(), ms })
    const result = toRecord(finished, asked, { AssessmentName: name, AssessmentMode: 'Quick Practice' }, domains)
    window.scrollTo({ top: 0 })
    practiceStore.update(userId, () => ({ name, domains, session: finished, record: result }))
    save(result)
  }
  return (
    <PracticeSession key={session.assessmentId} name={name} session={session} questions={asked} dispatch={dispatch} onFinish={finish} onDiscard={clear} />
  )
}
