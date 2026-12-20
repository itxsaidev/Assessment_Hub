import { useQuery } from '@tanstack/react-query'
import { useUser } from '@/auth/auth-context'
import { isOwnedBy } from '@/domain/assessment'
import { odataString } from '@/services/list-repository'
import { answersRepository, attemptsRepository } from '@/services/lists'

// Graph can't filter by Created By, so other people's results are dropped as soon as they arrive. No page ever receives them.

/** The signed-in user's attempts, newest first. */
export function useAttempts() {
  const user = useUser()
  return useQuery({
    queryKey: ['attempts', user.id],
    queryFn: async () => (await attemptsRepository.list({ orderBy: 'fields/StartedAt desc' })).filter((attempt) => isOwnedBy(user, attempt)),
  })
}

/** The signed-in user's answers for a few attempts, read through the indexed AssessmentID column. */
export function useAnswers(assessmentIds: string[]) {
  const user = useUser()
  return useQuery({
    queryKey: ['answers', user.id, assessmentIds],
    queryFn: async () => {
      const filter = assessmentIds.map((id) => `fields/AssessmentID eq ${odataString(id)}`).join(' or ')
      return (await answersRepository.list({ filter })).filter((answer) => isOwnedBy(user, answer))
    },
    enabled: assessmentIds.length > 0,
  })
}
