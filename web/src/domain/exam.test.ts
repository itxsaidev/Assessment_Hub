import { describe, expect, it } from 'vitest'
import { EXAM, finishExam, questionState, ranOutOfTime, secondsLeft, toExamRecord, warningFor } from './exam'
import { blankQuestion, DOMAINS } from './question'
import type { Letter, Question } from './question'
import { scoreByDomain, scoreSession, updateSession } from './session'
import type { Session } from './session'

const START = Date.parse('2026-12-20T10:00:00.000Z')
const MINUTE = 60_000
const questions: Question[] = Array.from({ length: 50 }, (_, index) => ({
  ...blankQuestion,
  QuestionID: `Q${index + 1}`,
  OptionA: 'One',
  OptionB: 'Two',
  OptionE: 'Five',
  CorrectAnswer: index % 2 ? 'A;E' : 'B',
  QuestionType: index % 2 ? 'Multiple Select' : 'Single Select',
  Domain: DOMAINS[index % 5],
}))
const start = (): Session => ({
  assessmentId: 'exam-1',
  questionIds: questions.map((question) => question.QuestionID),
  current: 0,
  responses: {},
  startedAt: new Date(START).toISOString(),
  ms: 0,
})
const select = (session: Session, index: number, letters: Letter[]) =>
  letters.reduce((current, letter) => updateSession(current, { type: 'select', id: `Q${index + 1}`, letter, multiple: index % 2 === 1 }), session)

describe('the clock', () => {
  it.each([
    [0, 3600],
    [1, 3600],
    [1000, 3599],
    [45 * MINUTE, 900],
    [60 * MINUTE - 1, 1],
    [60 * MINUTE, 0],
    [24 * 60 * MINUTE, 0],
    [-5 * MINUTE, 3600], // the computer's clock was set back
  ])('%i ms after the start leaves %i s', (elapsed, seconds) => expect(secondsLeft(start(), START + elapsed)).toBe(seconds))

  it.each([[901, undefined], [900, 15], [301, 15], [300, 5], [1, 5]])('%i s left shows warning %s', (seconds, warning) => expect(warningFor(seconds)).toBe(warning))
})

it('tells apart questions that are new, seen and answered', () => {
  let session = start()
  expect([questionState(session, 'Q1'), questionState(session, 'Q2')]).toEqual(['visited', 'new'])
  session = updateSession(session, { type: 'go', from: 'Q1', index: 3, ms: 0 })
  expect(['Q1', 'Q2', 'Q4'].map((id) => questionState(session, id))).toEqual(['visited', 'new', 'visited'])
  session = select(session, 3, ['A'])
  expect(questionState(session, 'Q4')).toBe('answered')
  expect(questionState(select(session, 3, ['A']), 'Q4')).toBe('visited') // cleared again
})

describe('finishing', () => {
  it('scores all 50 questions and saves only the answered ones', () => {
    let session = start()
    for (let index = 0; index < 50; index++) {
      if (index < 30) session = select(session, index, index % 2 ? ['E', 'A'] : ['B']) // right
      else if (index < 45) session = select(session, index, ['A']) // wrong, or only part of the answer
    }
    const done = finishExam(session, 'Q1', 2000, START + 20 * MINUTE)
    expect(scoreSession(done, questions)).toEqual({ total: 50, answered: 45, correct: 30, incorrect: 15, unanswered: 5, score: 60, accuracy: 66.67 })
    const { attempt, answers } = toExamRecord(done, questions)
    expect(attempt).toMatchObject({
      AssessmentName: 'Mock exam (60 minutes)',
      AssessmentMode: 'Full Mock Exam',
      Status: 'Completed',
      TotalQuestions: EXAM.questions,
      CorrectAnswers: 30,
      IncorrectAnswers: 15,
      Unanswered: 5,
      Score: 60,
      TimeTaken: 1200,
      CompletedAt: '2026-12-20T10:20:00.000Z',
    })
    expect(answers).toHaveLength(45)
    expect(new Set(answers.map((answer) => answer.ResponseID)).size).toBe(45)
    expect(ranOutOfTime(done)).toBe(false)
  })

  it('stops at the deadline when the page was closed past it', () => {
    const done = finishExam(select(start(), 0, ['B']), 'Q1', 180 * MINUTE, START + 180 * MINUTE)
    expect(done).toMatchObject({ completedAt: '2026-12-20T11:00:00.000Z', ms: 60 * MINUTE })
    expect(done.responses.Q1).toMatchObject({ submittedAt: '2026-12-20T11:00:00.000Z', ms: 60 * MINUTE })
    expect(ranOutOfTime(done)).toBe(true)
  })

  it('happens once, and then nothing can change', () => {
    const done = finishExam(select(start(), 0, ['B']), 'Q1', 0, START + MINUTE)
    expect(finishExam(done, 'Q1', 0, START + 2 * MINUTE)).toBe(done)
    expect(select(done, 1, ['A'])).toBe(done)
  })
})

it('scores each domain against every question asked in it, weakest first', () => {
  let session = start()
  for (const index of [0, 5, 10]) session = select(session, index, index % 2 ? ['A', 'E'] : ['B'])
  const rows = scoreByDomain(finishExam(session, 'Q1', 0, START + MINUTE), questions)
  expect(rows).toHaveLength(5)
  expect(rows.at(-1)).toEqual({ domain: 'Business Value', total: 10, correct: 3, percent: 30 })
})
