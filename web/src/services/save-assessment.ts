import type { AssessmentRecord } from '@/domain/session'
import { odataString } from './list-repository'
import { answersRepository, attemptsRepository } from './lists'

const AT_ONCE = 4 // keeps clear of SharePoint's throttling

/**
 * Saves a finished assessment. The attempt goes last, so it only appears once all its answers are stored.
 * Safe to repeat after a failure: anything already saved is skipped. The lock stops two tabs saving the same one at once.
 */
export async function saveAssessment(record: AssessmentRecord): Promise<void> {
  await navigator.locks.request(`save-${record.attempt.AssessmentID}`, () => save(record))
}

async function save({ attempt, answers }: AssessmentRecord) {
  const filter = `fields/AssessmentID eq ${odataString(attempt.AssessmentID)}`
  const [savedAttempts, savedAnswers] = await Promise.all([attemptsRepository.list({ filter }), answersRepository.list({ filter })])
  if (savedAttempts.length > 0) return

  const saved = new Set(savedAnswers.map((answer) => answer.ResponseID))
  const remaining = answers.filter((answer) => !saved.has(answer.ResponseID))
  for (let start = 0; start < remaining.length; start += AT_ONCE) {
    // Wait for the whole group even if one fails, so a retry never overlaps a write still under way.
    const results = await Promise.allSettled(remaining.slice(start, start + AT_ONCE).map((answer) => answersRepository.create(answer)))
    const failure = results.find((result) => result.status === 'rejected')
    if (failure) throw failure.reason
  }
  await attemptsRepository.create(attempt)
}
