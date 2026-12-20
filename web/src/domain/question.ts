/** Question rules shared by the editor, import and assessments. Choice values match the SharePoint columns exactly. */
import { certification } from './certification'

export const DOMAINS = certification.domains
export const DIFFICULTIES = ['Easy', 'Medium', 'Hard'] as const
export const QUESTION_TYPES = ['Single Select', 'Multiple Select', 'True/False'] as const
export const LETTERS = ['A', 'B', 'C', 'D', 'E'] as const

export type Domain = (typeof DOMAINS)[number]
export type Difficulty = (typeof DIFFICULTIES)[number]
export type QuestionType = (typeof QUESTION_TYPES)[number]
export type Letter = (typeof LETTERS)[number]

export interface Question {
  QuestionID: string
  Question: string
  OptionA: string
  OptionB: string
  OptionC: string
  OptionD: string
  OptionE: string
  /** Option letters separated by semicolons, e.g. "B" or "A;C" */
  CorrectAnswer: string
  Explanation: string
  Domain: Domain | ''
  Topic: string
  Difficulty: Difficulty | ''
  QuestionType: QuestionType | ''
  IsBookmarked: boolean
  IsActive: boolean
  Source: string
  ReviewRequired: boolean
}

export const blankQuestion: Question = {
  QuestionID: '',
  Question: '',
  OptionA: '',
  OptionB: '',
  OptionC: '',
  OptionD: '',
  OptionE: '',
  CorrectAnswer: '',
  Explanation: '',
  Domain: '',
  Topic: '',
  Difficulty: '',
  QuestionType: '',
  IsBookmarked: false,
  IsActive: true,
  Source: '',
  ReviewRequired: false,
}

export const optionKey = (letter: Letter) => `Option${letter}` as const

/** Reads "B", "A;C", "a, c", "AC", "True" or "False" as option letters in order. */
export function parseAnswer(value: string): Letter[] {
  const text = value.trim().toUpperCase()
  if (text === 'TRUE') return ['A']
  if (text === 'FALSE') return ['B']
  if (!/^[A-E\s;,|&]*$/.test(text)) return []
  return LETTERS.filter((letter) => text.includes(letter))
}

export const formatAnswer = (letters: Letter[]) => LETTERS.filter((letter) => letters.includes(letter)).join(';')

export type QuestionErrors = Partial<Record<keyof Question, string>>

const TEXT_LIMIT = 255 // SharePoint's limit for single-line text

export function validateQuestion(question: Question, takenIds: ReadonlySet<string>): QuestionErrors {
  const errors: QuestionErrors = {}
  const require = (key: keyof Question, message: string) => {
    if (!String(question[key]).trim()) errors[key] = message
  }

  require('QuestionID', 'Enter an ID.')
  require('Question', 'Enter the question.')
  require('OptionA', 'Enter option A.')
  require('OptionB', 'Enter option B.')
  require('Domain', 'Choose a domain.')
  require('Topic', 'Enter a topic.')
  require('Difficulty', 'Choose a difficulty.')
  require('QuestionType', 'Choose a question type.')

  for (const key of ['QuestionID', 'Topic', 'Source'] as const) {
    if (question[key].length > TEXT_LIMIT) errors[key] = `Use ${TEXT_LIMIT} characters or fewer.`
  }
  if (takenIds.has(question.QuestionID.trim().toLowerCase())) errors.QuestionID = 'Another question already uses this ID.'
  LETTERS.forEach((letter, index) => {
    const later = LETTERS.slice(index + 1).find((other) => question[optionKey(other)].trim())
    if (index > 1 && later && !question[optionKey(letter)].trim()) errors[optionKey(letter)] = `Fill in option ${letter} before option ${later}.`
  })

  LETTERS.forEach((letter, index) => {
    const text = question[optionKey(letter)].trim().toLowerCase()
    const twin = text && LETTERS.slice(0, index).find((other) => question[optionKey(other)].trim().toLowerCase() === text)
    if (twin) errors[optionKey(letter)] = `This repeats option ${twin}.`
  })

  const answers = parseAnswer(question.CorrectAnswer)
  const emptyAnswer = answers.find((letter) => !question[optionKey(letter)].trim())
  if (answers.length === 0) errors.CorrectAnswer = 'Mark the correct answer.'
  else if (emptyAnswer) errors.CorrectAnswer = `Option ${emptyAnswer} is marked correct but is empty.`
  else if (question.QuestionType === 'Multiple Select' && answers.length < 2) errors.CorrectAnswer = 'Mark at least two correct answers.'
  else if (question.QuestionType !== 'Multiple Select' && answers.length > 1) errors.CorrectAnswer = 'Mark only one correct answer.'

  return errors
}

/** Whether a stored question can be answered and marked. Difficulty is optional in SharePoint, so it doesn't count. */
export const isComplete = (question: Question): boolean =>
  Object.keys(validateQuestion(question, new Set())).every((key) => key === 'Difficulty')

/** Every assessment must draw only from questions that pass this. */
export const isReadyForAssessment = (question: Question): boolean => question.IsActive && !question.ReviewRequired && isComplete(question)

/** Suggests the next ID in the Q0001 series. */
export function nextQuestionId(ids: string[]): string {
  const highest = ids.reduce((max, id) => Math.max(max, Number(/^Q(\d+)$/i.exec(id)?.[1] ?? 0)), 0)
  return `Q${String(highest + 1).padStart(4, '0')}`
}
