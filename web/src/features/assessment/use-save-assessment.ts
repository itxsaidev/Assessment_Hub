import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query'
import { useUser } from '@/auth/auth-context'
import type { StoredState } from '@/lib/stored-state'
import { saveAssessment } from '@/services/save-assessment'
import type { StoredAssessment } from './store'

/** Saves a finished assessment, and carries on if the user moves to another page meanwhile. */
export function useSaveAssessment(store: StoredState<StoredAssessment>) {
  const userId = useUser().id
  const client = useQueryClient()
  const mutationKey = ['save-assessment', store.name]
  const { mutate } = useMutation({
    mutationKey,
    mutationFn: saveAssessment,
    onSuccess: (_, { attempt }) => {
      store.update(userId, (stored) => (stored?.session.assessmentId === attempt.AssessmentID ? { ...stored, saved: true } : stored))
      void client.invalidateQueries({ queryKey: ['attempts'] })
      void client.invalidateQueries({ queryKey: ['answers'] })
    },
  })
  // Read from the shared cache, so every page sees a save that another one started.
  const latest = useMutationState({ filters: { mutationKey }, select: (mutation) => mutation.state }).at(-1)
  return {
    save: mutate,
    error: latest?.error ?? null,
    isSaving: latest?.status === 'pending',
    /** Waiting for the connection to come back */
    isOffline: latest?.status === 'pending' && latest.isPaused,
  }
}
