import { describe, expect, it } from 'vitest'
import { blankQuestion, formatAnswer, isReadyForAssessment, nextQuestionId, parseAnswer, validateQuestion } from './question'
import type { Question } from './question'

const valid: Question = {
  ...blankQuestion,
  QuestionID: 'Q0001',
  Question: 'Which product builds apps?',
  OptionA: 'Power Apps',
  OptionB: 'Power BI',
  CorrectAnswer: 'A',
  Domain: 'Power Apps',
  Topic: 'Canvas apps',
  Difficulty: 'Easy',
  QuestionType: 'Single Select',
}
const check = (changes: Partial<Question>, taken: string[] = []) => validateQuestion({ ...valid, ...changes }, new Set(taken))

describe('answers', () => {
  it.each([
    ['B', ['B']],
    ['c;a', ['A', 'C']],
    ['A, C', ['A', 'C']],
    ['AC', ['A', 'C']],
    ['True', ['A']],
    ['false', ['B']],
    ['', []],
    ['Power BI', []],
    ['e;b', ['B', 'E']],
    ['F', []],
  ])('reads %j', (text, letters) => expect(parseAnswer(text)).toEqual(letters))

  it('writes letters in order', () => expect(formatAnswer(['D', 'A'])).toBe('A;D'))
})

describe('validateQuestion', () => {
  it('accepts a complete question', () => expect(check({})).toEqual({}))
  it('rejects an ID in use, ignoring case', () => expect(check({}, ['q0001'])).toHaveProperty('QuestionID'))
  it('rejects an answer that points to an empty option', () => expect(check({ CorrectAnswer: 'C' })).toHaveProperty('CorrectAnswer'))
  it('needs one answer for single select', () => expect(check({ CorrectAnswer: 'A;B' })).toHaveProperty('CorrectAnswer'))
  it('needs two answers for multiple select', () =>
    expect(check({ QuestionType: 'Multiple Select' })).toHaveProperty('CorrectAnswer'))
  it('rejects option D without option C', () => expect(check({ OptionD: 'x' })).toHaveProperty('OptionC'))
  it('rejects option E after a gap', () => expect(Object.keys(check({ OptionC: 'x', OptionE: 'y' }))).toEqual(['OptionD']))
  it('accepts five options with the fifth correct', () => expect(check({ OptionC: 'x', OptionD: 'y', OptionE: 'z', CorrectAnswer: 'E' })).toEqual({}))
  it('rejects a repeated option, ignoring case', () => expect(check({ OptionB: ' power apps' })).toHaveProperty('OptionB'))
  it('enforces the SharePoint text limit', () => expect(check({ Topic: 'x'.repeat(256) })).toHaveProperty('Topic'))
  it('reports every missing field', () =>
    expect(Object.keys(validateQuestion(blankQuestion, new Set())).sort()).toEqual(
      ['CorrectAnswer', 'Difficulty', 'Domain', 'OptionA', 'OptionB', 'Question', 'QuestionID', 'QuestionType', 'Topic'],
    ))
})

describe('isReadyForAssessment', () => {
  it('accepts a complete, active question, even without a difficulty', () => expect(isReadyForAssessment({ ...valid, Difficulty: '' })).toBe(true))
  it.each([
    ['inactive', { IsActive: false }],
    ['awaiting review', { ReviewRequired: true }],
    ['missing option B', { OptionB: '' }],
    ['marked with an empty option', { CorrectAnswer: 'D' }],
  ])('rejects a question that is %s', (_, changes) => expect(isReadyForAssessment({ ...valid, ...changes })).toBe(false))
})

it('suggests the next ID', () => {
  expect(nextQuestionId([])).toBe('Q0001')
  expect(nextQuestionId(['Q0009', 'Q0120', 'custom-7'])).toBe('Q0121')
})
