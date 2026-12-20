import type { SignedInUser } from '@/auth/types'
import type { ItemMeta } from '@/services/list-repository'
import type { Domain } from './question'

export const ASSESSMENT_MODES = [
  'Quick Practice',
  'Topic-wise Practice',
  'Domain Assessment',
  'Full Mock Exam',
  'Weak Area Test',
  'Daily Challenge',
  'Custom Assessment',
] as const

export interface Attempt {
  AssessmentID: string
  AssessmentName: string
  AssessmentMode: (typeof ASSESSMENT_MODES)[number] | ''
  TotalQuestions: number
  CorrectAnswers: number
  IncorrectAnswers: number
  Unanswered: number
  /** Percentage, 0 to 100 */
  Score: number
  /** Seconds */
  TimeTaken: number
  SelectedDomains: string
  SelectedTopics: string
  StartedAt: string
  CompletedAt: string
  Status: 'In Progress' | 'Completed' | 'Abandoned' | ''
  QuestionIDs: string
  /** Percentage, 0 to 100 */
  TargetScore: number
}

export const blankAttempt: Attempt = {
  AssessmentID: '',
  AssessmentName: '',
  AssessmentMode: '',
  TotalQuestions: 0,
  CorrectAnswers: 0,
  IncorrectAnswers: 0,
  Unanswered: 0,
  Score: 0,
  TimeTaken: 0,
  SelectedDomains: '',
  SelectedTopics: '',
  StartedAt: '',
  CompletedAt: '',
  Status: '',
  QuestionIDs: '',
  TargetScore: 0,
}

export interface Answer {
  ResponseID: string
  AssessmentID: string
  QuestionID: string
  QuestionTextSnapshot: string
  SelectedAnswer: string
  CorrectAnswer: string
  IsCorrect: boolean
  IsMarkedForReview: boolean
  /** Seconds */
  TimeSpent: number
  Confidence: 'Confident' | 'Not Sure' | 'Guessing' | ''
  Domain: Domain | ''
  Topic: string
  ExplanationSnapshot: string
  AttemptedAt: string
}

export const blankAnswer: Answer = {
  ResponseID: '',
  AssessmentID: '',
  QuestionID: '',
  QuestionTextSnapshot: '',
  SelectedAnswer: '',
  CorrectAnswer: '',
  IsCorrect: false,
  IsMarkedForReview: false,
  TimeSpent: 0,
  Confidence: '',
  Domain: '',
  Topic: '',
  ExplanationSnapshot: '',
  AttemptedAt: '',
}

/** The lists have no user column, so ownership comes from SharePoint's built-in Created By. */
export function isOwnedBy(user: SignedInUser, item: ItemMeta): boolean {
  if (item.authorId) return item.authorId.toLowerCase() === user.id.toLowerCase()
  return !!item.authorEmail && item.authorEmail.toLowerCase() === user.email.toLowerCase()
}
