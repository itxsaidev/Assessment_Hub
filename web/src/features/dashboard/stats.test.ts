import { describe, expect, it } from 'vitest'
import { blankAnswer, blankAttempt, isOwnedBy } from '@/domain/assessment'
import { blankQuestion } from '@/domain/question'
import type { Domain } from '@/domain/question'
import { accuracyByDomain, activeByDomain, describeProgress, rankTopics, recentActivity, summarize } from './stats'

it('summarises completed attempts', () => {
  expect(summarize([])).toBeNull()
  expect(
    summarize([
      { ...blankAttempt, Score: 60, TimeTaken: 100 },
      { ...blankAttempt, Score: 90, TimeTaken: 50 },
    ]),
  ).toEqual({ count: 2, average: 75, best: 90, seconds: 150 })
})

it('ranks domains from weakest, leaving out those with no answers', () => {
  const answer = (domain: Domain, correct: boolean) => ({ ...blankAnswer, Domain: domain, IsCorrect: correct })
  expect(accuracyByDomain([answer('Power Apps', true), answer('Power Apps', false), answer('Business Value', true), answer('Power Automate', false)])).toEqual([
    { domain: 'Power Automate', answered: 1, correct: 0, percent: 0 },
    { domain: 'Power Apps', answered: 2, correct: 1, percent: 50 },
    { domain: 'Business Value', answered: 1, correct: 1, percent: 100 },
  ])
})

it('counts only active questions, and keeps empty domains visible', () => {
  const rows = activeByDomain([
    { ...blankQuestion, Domain: 'Power Apps' },
    { ...blankQuestion, Domain: 'Power Apps', IsActive: false },
  ])
  expect(rows).toHaveLength(5)
  expect(rows.find((row) => row.domain === 'Power Apps')?.count).toBe(1)
})

describe('isOwnedBy', () => {
  const user = { id: 'ABC', name: 'A', email: 'a@x.com' }
  const item = { itemId: '1', etag: '' }
  it('matches on ID, ignoring case', () => expect(isOwnedBy(user, { ...item, authorId: 'abc' })).toBe(true))
  it('trusts the ID over a matching email', () => expect(isOwnedBy(user, { ...item, authorId: 'other', authorEmail: 'a@x.com' })).toBe(false))
  it('falls back to email', () => expect(isOwnedBy(user, { ...item, authorEmail: 'A@x.com' })).toBe(true))
  it('rejects items with no author', () => expect(isOwnedBy(user, item)).toBe(false))
})

it('splits topics into weak and strong, leaving out those with one answer', () => {
  const answers = (Topic: string, ...results: boolean[]) => results.map((IsCorrect) => ({ ...blankAnswer, Topic, IsCorrect }))
  const { weak, strong } = rankTopics([
    ...answers('Once', false),
    ...answers('Half', true, false),
    ...answers('Bad', false, false, false),
    ...answers('Middling', true, true, false),
    ...answers('Good', true, true, true, true, false),
    ...answers('', false, false),
  ])
  expect(weak.map(({ topic, percent }) => [topic, percent])).toEqual([['Bad', 0], ['Half', 50]])
  expect(strong.map(({ topic, percent }) => [topic, percent])).toEqual([['Good', 80]])
})

it('counts the questions answered each day, up to today', () => {
  const on = (date: Date, CorrectAnswers: number, IncorrectAnswers: number) => ({ ...blankAttempt, CompletedAt: date.toISOString(), CorrectAnswers, IncorrectAnswers, Unanswered: 5 })
  const days = recentActivity(
    [on(new Date(2026, 11, 20, 0, 5), 3, 2), on(new Date(2026, 11, 20, 23, 0), 1, 0), on(new Date(2026, 11, 18, 12), 4, 0), on(new Date(2026, 11, 17, 12), 9, 9)],
    3,
    new Date(2026, 11, 20, 12),
  )
  expect(days.map((day) => [day.date.getDate(), day.answered])).toEqual([[18, 4], [19, 0], [20, 6]])
})

it('describes the latest result', () => {
  const scored = (...scores: number[]) => scores.map((Score) => ({ ...blankAttempt, Score }))
  const domains = [{ domain: 'Power Apps', answered: 4, correct: 1, percent: 25 }, { domain: 'Business Value', answered: 2, correct: 2, percent: 100 }] as const
  expect(describeProgress([], [])).toBe('')
  expect(describeProgress(scored(70), [])).toBe('You scored 70% in your first assessment.')
  expect(describeProgress(scored(70, 60), [...domains])).toBe('You scored 70% in your latest assessment, 10 points higher than the one before. Power Apps needs the most work, at 25% correct.')
  expect(describeProgress(scored(59, 60), [domains[1]])).toBe('You scored 59% in your latest assessment, 1 point lower than the one before.')
  expect(describeProgress(scored(66.67, 67), [])).toContain('the same as the one before')
})
