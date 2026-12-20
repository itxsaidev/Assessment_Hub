import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useUser } from '@/auth/auth-context'
import type { Question } from '@/domain/question'
import { pickQuestions } from '@/domain/session'
import { ConfirmDiscard } from './confirm-discard'
import { newAssessment, practiceStore, RETRY_NAME } from './store'

/** Opens chosen questions as a quick practice, asking first if that would replace one that isn't saved. Render `dialog`. */
export function usePractise() {
  const userId = useUser().id
  const navigate = useNavigate()
  const current = practiceStore.useValue(userId)
  const [replacing, setReplacing] = useState<() => void>()

  const practise = (questions: Question[]) => {
    const begin = () => {
      practiceStore.update(userId, () => newAssessment(RETRY_NAME, pickQuestions(questions, questions.length)))
      void navigate('/practice')
    }
    if (current && !current.saved) setReplacing(() => begin)
    else begin()
  }
  const dialog = (
    <ConfirmDiscard
      title="Replace your current practice?"
      description="You have a quick practice that isn’t finished or saved. Practising these questions discards it."
      confirm="Replace it"
      action={replacing}
      onClose={() => setReplacing(undefined)}
    />
  )
  return { practise, dialog }
}
