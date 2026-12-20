import { describe, expect, it } from 'vitest'
import { describeGap, draftFrom, GAPS, pendingQuestions, validateCompletion } from './preparation'
import type { PreparedQuestion } from './preparation'
import { blankQuestion, isReadyForAssessment } from './question'

const prepared = (changes: Partial<PreparedQuestion['fields']> = {}, checkAnswer?: string): PreparedQuestion => ({
  fields: {
    QuestionID: 'Q0001',
    Question: 'Which?',
    OptionA: 'One',
    OptionB: 'Two',
    CorrectAnswer: 'B',
    Domain: 'Power Apps',
    Topic: 'Apps',
    QuestionType: 'Single Select',
    IsActive: false,
    ReviewRequired: true,
    Source: 'Practice, question 1 of 50. Incomplete – Options Required',
    ...changes,
  },
  checkAnswer,
})
const complete = (question: PreparedQuestion, changes = {}) => validateCompletion({ ...draftFrom(question), ...changes }, question, new Set())

it('says which option is missing', () => {
  expect(describeGap(prepared({ OptionB: undefined }))).toContain('Option B')
  expect(describeGap(prepared())).toContain('Option C')
  expect(describeGap(prepared({ OptionC: 'Three', OptionD: 'Four' }))).toContain('Option E')
  expect(GAPS.check.test(prepared({}, 'Doubtful'))).toBe(true)
})

it('leaves out questions already in SharePoint, ignoring case', () => {
  const pending = pendingQuestions([prepared(), prepared({ QuestionID: 'Q0002' })], [{ ...blankQuestion, QuestionID: 'q0001' }])
  expect(pending.map((each) => each.fields.QuestionID)).toEqual(['Q0002'])
})

describe('completing a question', () => {
  it('needs at least one new option', () => {
    expect(complete(prepared())).toHaveProperty('OptionC')
    expect(complete(prepared({ OptionB: undefined, CorrectAnswer: 'A' }))).toHaveProperty('OptionB')
    expect(complete(prepared(), { OptionC: 'Three' })).toEqual({})
  })
  it('rejects a repeated option', () => expect(complete(prepared(), { OptionC: ' two ' })).toHaveProperty('OptionC'))
  it('becomes ready for assessments', () => {
    const draft = { ...draftFrom(prepared()), OptionC: 'Three' }
    expect(draft.Source).toBe('Practice, question 1 of 50.')
    expect(isReadyForAssessment(draft)).toBe(true)
  })
  it('stays out of assessments while the answer is in doubt', () => {
    const draft = draftFrom(prepared({}, 'Doubtful'))
    expect(draft).toMatchObject({ IsActive: false, ReviewRequired: true })
    expect(isReadyForAssessment(draft)).toBe(false)
  })
})
