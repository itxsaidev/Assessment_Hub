import { describe, expect, it } from 'vitest'
import { blankQuestion } from './question'
import type { Letter, Question } from './question'
import { isCorrect, optionsOf, pickQuestions, scoreSession, startSession, toRecord, updateSession } from './session'
import type { Session } from './session'

const make = (QuestionID: string, changes: Partial<Question> = {}): Question => ({
  ...blankQuestion,
  QuestionID,
  Question: `Question ${QuestionID}`,
  OptionA: 'One',
  OptionB: 'Two',
  CorrectAnswer: 'B',
  QuestionType: 'Single Select',
  Domain: 'Power Apps',
  Topic: 'Canvas apps',
  Explanation: 'Because.',
  ...changes,
})
const single = make('Q1', { OptionC: 'Three', OptionD: 'Four' })
const five = make('Q2', { OptionC: 'Three', OptionD: 'Four', OptionE: 'Five', CorrectAnswer: 'A;E', QuestionType: 'Multiple Select' })
const trueFalse = make('Q3', { OptionA: 'True', OptionB: 'False', CorrectAnswer: 'False', QuestionType: 'True/False' })
const questions = [single, five, trueFalse]

const choose = (session: Session, question: Question, letters: Letter[], ms = 0) =>
  updateSession(
    letters.reduce(
      (current, letter) => updateSession(current, { type: 'select', id: question.QuestionID, letter, multiple: question.QuestionType === 'Multiple Select' }),
      session,
    ),
    { type: 'submit', id: question.QuestionID, at: '2026-12-20T10:00:00Z', ms },
  )
const start = () => startSession(questions.map((question) => question.QuestionID))

describe('marking', () => {
  it.each<[string, Question, Letter[], boolean]>([
    ['single select, right', single, ['B'], true],
    ['single select, wrong', single, ['A'], false],
    ['every correct option in any order', five, ['E', 'A'], true],
    ['only some correct options', five, ['A'], false],
    ['a wrong option as well', five, ['A', 'B', 'E'], false],
    ['true/false stored as a word', trueFalse, ['B'], true],
    ['nothing selected', single, [], false],
  ])('%s', (_, question, selected, expected) => expect(isCorrect(question, selected)).toBe(expected))

  it('offers only the options that exist', () => {
    expect(optionsOf(five).map(({ letter }) => letter)).toEqual(['A', 'B', 'C', 'D', 'E'])
    expect(optionsOf(trueFalse).map(({ text }) => text)).toEqual(['True', 'False'])
  })
})

describe('updateSession', () => {
  it('replaces a single choice, and toggles multiple choices', () => {
    const replaced = choose(start(), single, ['A', 'B'])
    expect(replaced.responses.Q1.selected).toEqual(['B'])
    expect(choose(start(), five, ['A', 'B', 'E', 'B']).responses.Q2.selected).toEqual(['A', 'E'])
  })
  it('needs a selection to submit', () => expect(choose(start(), single, []).responses.Q1.submittedAt).toBeUndefined())
  it('locks a submitted answer', () => {
    const session = choose(start(), single, ['A'])
    expect(updateSession(session, { type: 'select', id: 'Q1', letter: 'B', multiple: false })).toBe(session)
  })
  it('counts answering time separately from reading the explanation', () => {
    let session = choose(start(), single, ['A'], 4000)
    session = updateSession(session, { type: 'go', from: 'Q1', index: 1, ms: 6000 })
    expect(session).toMatchObject({ current: 1, ms: 10_000 })
    expect(session.responses.Q1.ms).toBe(4000)
  })
  it('cannot change after it finishes', () => {
    const done = updateSession(start(), { type: 'finish', id: 'Q1', at: '2026-12-20T10:05:00Z', ms: 0 })
    expect(updateSession(done, { type: 'time', id: 'Q1', ms: 5000 })).toBe(done)
  })
})

it('scores against every question, and accuracy against the answered ones', () => {
  const session = choose(choose(start(), single, ['B']), five, ['A'])
  expect(scoreSession(session, questions)).toEqual({ total: 3, answered: 2, correct: 1, incorrect: 1, unanswered: 1, score: 33.33, accuracy: 50 })
  expect(scoreSession(start(), questions)).toMatchObject({ score: 0, accuracy: 0 })
})

it('picks a random selection without repeats or changes to the list', () => {
  const ids = [1, 2, 3, 4, 5]
  const picked = pickQuestions(ids, 3)
  expect(new Set(picked).size).toBe(3)
  expect(ids).toEqual([1, 2, 3, 4, 5])
  expect(pickQuestions(ids, 99)).toHaveLength(5)
})

it('builds the SharePoint items, leaving out unanswered questions', () => {
  const answered = choose(choose(start(), single, ['B'], 2600), five, ['E', 'B'], 1000)
  const session = updateSession(answered, { type: 'finish', id: 'Q2', at: '2026-12-20T10:05:00Z', ms: 400 })
  const { attempt, answers } = toRecord(session, questions, { AssessmentName: 'Quick practice', AssessmentMode: 'Quick Practice' })
  expect(attempt).toMatchObject({
    AssessmentID: session.assessmentId,
    AssessmentMode: 'Quick Practice',
    TotalQuestions: 3,
    CorrectAnswers: 1,
    IncorrectAnswers: 1,
    Unanswered: 1,
    Score: 33.33,
    TimeTaken: 4,
    Status: 'Completed',
    QuestionIDs: '["Q1","Q2","Q3"]',
    CompletedAt: '2026-12-20T10:05:00Z',
  })
  expect(answers.map((answer) => [answer.ResponseID, answer.SelectedAnswer, answer.CorrectAnswer, answer.IsCorrect, answer.TimeSpent])).toEqual([
    [`${session.assessmentId}-Q1`, 'B', 'B', true, 3],
    [`${session.assessmentId}-Q2`, 'B;E', 'A;E', false, 1],
  ])
})
