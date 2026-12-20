import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router'
import { useUser } from '@/auth/auth-context'
import { examStore, isInProgress } from '@/features/assessment/store'
import { useSaveAssessment } from '@/features/assessment/use-save-assessment'

/**
 * Returns the user to an exam in progress: the other pages would show its answers, and the exam has to be open to end on time.
 * This is checked when a page opens, not while it's open, so it never closes a page that another tab is editing.
 */
export function ExamGuard({ children }: { children: ReactNode }) {
  useLocation() // check again on every move between pages
  const userId = useUser().id
  if (isInProgress(examStore.read(userId))) return <Navigate to="/exam/session" replace />
  return (
    <>
      <PendingExamSave userId={userId} />
      {children}
    </>
  )
}

/** Saves a finished exam: as soon as it ends, when the app is next opened, and when the connection comes back. */
function PendingExamSave({ userId }: { userId: string }) {
  const exam = examStore.useValue(userId)
  const { save, isSaving } = useSaveAssessment(examStore)
  const record = exam?.saved ? undefined : exam?.record
  const started = useRef<string>(undefined)

  useEffect(() => {
    if (!record || started.current === record.attempt.AssessmentID) return
    started.current = record.attempt.AssessmentID
    save(record)
  }, [record, save])

  useEffect(() => {
    if (!record || isSaving) return
    const retry = () => save(record)
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [record, isSaving, save])
  return null
}
