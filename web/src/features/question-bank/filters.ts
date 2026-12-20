import { isComplete } from '@/domain/question'
import type { Question } from '@/domain/question'

export const STATUS_FILTERS = {
  active: { label: 'Active', test: (question: Question) => question.IsActive },
  inactive: { label: 'Inactive', test: (question: Question) => !question.IsActive },
  review: { label: 'Needs review', test: (question: Question) => question.ReviewRequired || !isComplete(question) },
  bookmarked: { label: 'Bookmarked', test: (question: Question) => question.IsBookmarked },
}

export interface Filters {
  search: string
  domain: string
  topic: string
  difficulty: string
  type: string
  status: string
}

/** The topics in use, within one domain if it's given. */
export const topicsIn = (questions: Question[], domain: string) =>
  [...new Set(questions.filter((question) => !domain || question.Domain === domain).map((question) => question.Topic))].filter(Boolean).sort((a, b) => a.localeCompare(b))

export function filterQuestions<T extends Question>(questions: T[], filters: Filters): T[] {
  const words = filters.search.toLowerCase().split(/\s+/).filter(Boolean)
  const status = Object.hasOwn(STATUS_FILTERS, filters.status) ? STATUS_FILTERS[filters.status as keyof typeof STATUS_FILTERS] : undefined
  return questions.filter((question) => {
    if (filters.domain && question.Domain !== filters.domain) return false
    if (filters.topic && question.Topic !== filters.topic) return false
    if (filters.difficulty && question.Difficulty !== filters.difficulty) return false
    if (filters.type && question.QuestionType !== filters.type) return false
    if (status && !status.test(question)) return false
    if (words.length === 0) return true
    const text = [question.QuestionID, question.Question, question.Topic, question.Source].join(' ').toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
