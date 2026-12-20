import type { Question } from '@/domain/question'
import { startSession } from '@/domain/session'
import type { AssessmentRecord, Session } from '@/domain/session'
import { createStoredState } from '@/lib/stored-state'

/** An assessment in this browser. `record` appears when it's finished, and `saved` once SharePoint has it. */
export interface StoredAssessment {
  name: string
  session: Session
  /** The domains the user chose to focus on, if any */
  domains?: string[]
  record?: AssessmentRecord
  saved?: boolean
}

export const practiceStore = createStoredState<StoredAssessment>('pl900-quick-practice', 'sessionStorage')
/** Outlives the tab, so closing the browser can't lose an exam. */
export const examStore = createStoredState<StoredAssessment>('pl900-mock-exam', 'localStorage')

export const RETRY_NAME = 'Quick practice retry'

export const newAssessment = (name: string, questions: Question[], domains?: string[]): StoredAssessment => ({
  name,
  domains,
  session: startSession(questions.map((question) => question.QuestionID)),
})

export const isInProgress = (stored: StoredAssessment | null): stored is StoredAssessment & { record?: undefined } => !!stored && !stored.record
