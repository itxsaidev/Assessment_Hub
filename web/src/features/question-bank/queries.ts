import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Question } from '@/domain/question'
import { notifyError } from '@/lib/notify'
import type { ListItem } from '@/services/list-repository'
import { questionsRepository } from '@/services/lists'

export type QuestionItem = ListItem<Question>

const QUESTIONS = ['questions']

export function useQuestions() {
  return useQuery({
    queryKey: QUESTIONS,
    // SharePoint returns items in the order they were created.
    queryFn: async () => (await questionsRepository.list()).sort((a, b) => a.QuestionID.localeCompare(b.QuestionID, undefined, { numeric: true })),
  })
}

/** Creates the question, or updates it when `original` is given. */
export function useSaveQuestion() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ question, original }: { question: Question; original?: QuestionItem }) =>
      original
        ? questionsRepository.update(original.itemId, question, original.etag)
        : questionsRepository.create(question),
    onSuccess: () => client.invalidateQueries({ queryKey: QUESTIONS }),
  })
}

/** Flips a Yes/No column straight away, and puts it back if SharePoint refuses. */
export function useSetQuestionFlag() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ itemId, flags }: { itemId: string; flags: Partial<Pick<Question, 'IsActive' | 'IsBookmarked' | 'ReviewRequired'>> }) =>
      questionsRepository.update(itemId, flags),
    onMutate: async ({ itemId, flags }) => {
      await client.cancelQueries({ queryKey: QUESTIONS })
      const previous = client.getQueryData<QuestionItem[]>(QUESTIONS)
      client.setQueryData<QuestionItem[]>(QUESTIONS, (items) =>
        items?.map((item) => (item.itemId === itemId ? { ...item, ...flags } : item)),
      )
      return { previous }
    },
    onError: (error, _variables, context) => {
      client.setQueryData(QUESTIONS, context?.previous)
      notifyError('That change wasn’t saved', error)
    },
    onSettled: () => client.invalidateQueries({ queryKey: QUESTIONS }),
  })
}

export function useDeleteQuestion() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (item: QuestionItem) => questionsRepository.remove(item.itemId),
    onSuccess: () => client.invalidateQueries({ queryKey: QUESTIONS }),
  })
}
