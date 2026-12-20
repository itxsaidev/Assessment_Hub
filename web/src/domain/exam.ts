import { certification } from './certification'
import type { Question } from './question'
import { responseTo, toRecord, updateSession } from './session'
import type { AssessmentRecord, Session } from './session'

export const EXAM = {
  title: `${certification.provider} ${certification.subject} (${certification.code})`,
  ...certification.exam,
}

const LENGTH = EXAM.minutes * 60_000

/** The end depends only on the saved start time, so reloading the page can't reset or pause the clock. */
const deadline = (session: Session) => Date.parse(session.startedAt) + LENGTH

/** Whole seconds left, from the full length down to 0. */
export const secondsLeft = (session: Session, now = Date.now()) =>
  Math.min(LENGTH / 1000, Math.max(0, Math.ceil((deadline(session) - now) / 1000)))

/** The warning that applies now: 15, 5 or none. */
export const warningFor = (seconds: number) => EXAM.warnings.findLast((minutes) => seconds <= minutes * 60)

export const ranOutOfTime = (session: Session) => session.ms >= LENGTH

export type QuestionState = 'answered' | 'visited' | 'new'

export function questionState(session: Session, id: string): QuestionState {
  if (responseTo(session, id).selected.length > 0) return 'answered'
  // Leaving a question records the time spent on it, so a question with a response has been seen.
  return session.responses[id] || session.questionIds[session.current] === id ? 'visited' : 'new'
}

/** Ends the exam and makes every selected answer final. Nothing counts after the deadline, even if the page was closed then. */
export function finishExam(session: Session, questionId: string, ms: number, now = Date.now()): Session {
  if (session.completedAt) return session
  const end = Math.min(now, deadline(session))
  const finished = updateSession(session, {
    type: 'finish',
    id: questionId,
    at: new Date(end).toISOString(),
    ms: Math.max(0, ms - (now - end)),
    submitAll: true,
  })
  // An exam takes as long as the clock ran, including any time spent away from the page.
  return { ...finished, ms: Math.max(0, end - Date.parse(session.startedAt)) }
}

/** The list has no column for the time allowed, so the name records it. */
export const toExamRecord = (session: Session, questions: Question[]): AssessmentRecord =>
  toRecord(session, questions, { AssessmentName: `Mock exam (${EXAM.minutes} minutes)`, AssessmentMode: 'Full Mock Exam' })
