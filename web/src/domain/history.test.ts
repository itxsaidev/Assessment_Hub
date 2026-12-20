import { expect, it } from 'vitest'
import { blankAnswer, blankAttempt } from './assessment'
import type { Answer, Attempt } from './assessment'
import { LOST_OPTION, recallAssessment, resultOf, typeNote } from './history'
import { blankQuestion } from './question'
import type { Question } from './question'
import { outcomeOf, scoreSession, startSession, toRecord, updateSession } from './session'

const make = (QuestionID: string, changes: Partial<Question> = {}): Question => ({
  ...blankQuestion,
  QuestionID,
  Question: `Question ${QuestionID}`,
  OptionA: 'One',
  OptionB: 'Two',
  CorrectAnswer: 'A',
  QuestionType: 'Single Select',
  Domain: 'Power Apps',
  Topic: 'Canvas apps',
  Explanation: 'Because.',
  ...changes,
})

const attempt: Attempt = {
  ...blankAttempt,
  AssessmentID: 'x',
  TotalQuestions: 3,
  CorrectAnswers: 1,
  IncorrectAnswers: 1,
  Unanswered: 1,
  Score: 33.33,
  TimeTaken: 90,
  QuestionIDs: '["Q2","Q1","Q3"]',
  StartedAt: '2026-12-20T10:00:00Z',
  CompletedAt: '2026-12-20T10:02:00Z',
}
const answer = (QuestionID: string, SelectedAnswer: string, changes: Partial<Answer> = {}): Answer => ({
  ...blankAnswer,
  AssessmentID: 'x',
  QuestionID,
  SelectedAnswer,
  CorrectAnswer: 'A',
  QuestionTextSnapshot: `Old ${QuestionID}`,
  ExplanationSnapshot: 'Old explanation',
  Domain: 'Power Apps',
  Topic: 'Old topic',
  AttemptedAt: '2026-12-20T10:01:00Z',
  ...changes,
})

it('gives back what was saved', () => {
  const questions = [make('Q1'), make('Q2', { CorrectAnswer: 'A;B', QuestionType: 'Multiple Select' }), make('Q3')]
  let session = startSession(['Q1', 'Q2', 'Q3'])
  session = updateSession(session, { type: 'select', id: 'Q1', letter: 'B', multiple: false })
  session = updateSession(session, { type: 'mark', id: 'Q1' })
  for (const letter of ['A', 'B'] as const) session = updateSession(session, { type: 'select', id: 'Q2', letter, multiple: true })
  session = updateSession(session, { type: 'finish', id: 'Q2', at: '2026-12-20T10:05:00Z', ms: 61_000, submitAll: true })
  const { attempt, answers } = toRecord(session, questions, { AssessmentName: 'Quick practice', AssessmentMode: 'Quick Practice' })

  const recalled = recallAssessment(attempt, answers.toReversed(), questions)
  expect(recalled.questions).toEqual(questions)
  expect(recalled.missing).toBe(0)
  expect(scoreSession(recalled.session, recalled.questions)).toEqual(scoreSession(session, questions))
  expect(resultOf(attempt)).toEqual(scoreSession(session, questions))
  expect(recalled.session.responses.Q1.marked).toBe(true)
  expect(recalled.session.ms).toBe(61_000)
})

it('keeps the question and answer as they were, in the order asked', () => {
  const bank = [make('Q1', { CorrectAnswer: 'B', Question: 'New text' }), make('Q2'), make('Q3')]
  const { session, questions } = recallAssessment(attempt, [answer('Q1', 'A'), answer('Q2', 'B')], bank)
  expect(questions.map((question) => question.QuestionID)).toEqual(['Q2', 'Q1', 'Q3'])
  expect(questions[1]).toMatchObject({ Question: 'Old Q1', CorrectAnswer: 'A', Explanation: 'Old explanation', Topic: 'Old topic', OptionA: 'One' })
  expect(questions.map((question) => outcomeOf(session, question))).toEqual(['incorrect', 'correct', 'unanswered'])
})

it('copes with questions and options that were deleted since', () => {
  const { questions, missing } = recallAssessment(attempt, [answer('Q1', 'C'), answer('Q2', 'B', { CorrectAnswer: 'A;B' })], [make('Q1')])
  expect(missing).toBe(1) // Q3 was never answered, and nothing is left of it
  expect(questions).toHaveLength(2)
  expect(questions[0]).toMatchObject({ QuestionID: 'Q2', OptionA: LOST_OPTION, OptionB: LOST_OPTION, OptionC: '', QuestionType: 'Multiple Select' })
  expect(questions[1]).toMatchObject({ QuestionID: 'Q1', OptionA: 'One', OptionC: LOST_OPTION })
})

it('falls back to the answers when the question list can’t be read', () => {
  for (const QuestionIDs of ['', 'oops', '{}', '[]']) {
    expect(recallAssessment({ ...attempt, QuestionIDs }, [answer('Q1', 'A')], []).questions).toHaveLength(1)
  }
})

it('names the type only when the name doesn’t', () => {
  expect(typeNote({ ...attempt, AssessmentName: 'Quick practice: Power Apps', AssessmentMode: 'Quick Practice' })).toBe('')
  expect(typeNote({ ...attempt, AssessmentName: 'Mock exam (60 minutes)', AssessmentMode: 'Full Mock Exam' })).toBe('Full Mock Exam')
})

it('has no accuracy without answers', () => {
  expect(resultOf({ ...attempt, CorrectAnswers: 0, IncorrectAnswers: 0 }).accuracy).toBe(0)
  expect(resultOf(attempt)).toMatchObject({ answered: 2, accuracy: 50, score: 33.33 })
})
