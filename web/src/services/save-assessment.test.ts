import { beforeEach, expect, it, vi } from 'vitest'
import { blankAnswer, blankAttempt } from '@/domain/assessment'

const { attempts, answers } = vi.hoisted(() => ({
  attempts: { list: vi.fn(), create: vi.fn() },
  answers: { list: vi.fn(), create: vi.fn() },
}))
vi.mock('./lists', () => ({ attemptsRepository: attempts, answersRepository: answers }))
vi.mock('./list-repository', () => ({ odataString: (value: string) => `'${value}'` }))

import { saveAssessment } from './save-assessment'

const record = {
  attempt: { ...blankAttempt, AssessmentID: 'a1' },
  answers: Array.from({ length: 6 }, (_, index) => ({ ...blankAnswer, AssessmentID: 'a1', ResponseID: `a1-Q${index}` })),
}

beforeEach(() => {
  vi.resetAllMocks()
  attempts.list.mockResolvedValue([])
  answers.list.mockResolvedValue([])
})

it('saves every answer, then the attempt', async () => {
  await saveAssessment(record)
  expect(answers.create).toHaveBeenCalledTimes(6)
  expect(attempts.create).toHaveBeenCalledExactlyOnceWith(record.attempt)
  expect(attempts.create.mock.invocationCallOrder[0]).toBeGreaterThan(Math.max(...answers.create.mock.invocationCallOrder))
})

it('leaves the attempt out when an answer fails, and waits for the rest of its group', async () => {
  let settled = 0
  answers.create.mockImplementation(async ({ ResponseID }) => {
    if (ResponseID === 'a1-Q0') throw new Error('refused')
    await Promise.resolve()
    settled++
  })
  await expect(saveAssessment(record)).rejects.toThrow('refused')
  expect(settled).toBe(3)
  expect(attempts.create).not.toHaveBeenCalled()
})

it('skips what an earlier try already saved', async () => {
  answers.list.mockResolvedValue(record.answers.slice(0, 4))
  await saveAssessment(record)
  expect(answers.create.mock.calls.map(([answer]) => answer.ResponseID)).toEqual(['a1-Q4', 'a1-Q5'])
  vi.clearAllMocks()
  attempts.list.mockResolvedValue([record.attempt])
  await saveAssessment(record)
  expect(answers.create).not.toHaveBeenCalled()
  expect(attempts.create).not.toHaveBeenCalled()
})
