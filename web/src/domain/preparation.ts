import { blankQuestion, LETTERS, optionKey, validateQuestion } from './question'
import type { Letter, Question, QuestionErrors } from './question'

/** A source question that can't go into SharePoint until its original options are filled in. */
export interface PreparedQuestion {
  fields: Partial<Question> & Pick<Question, 'QuestionID' | 'Question' | 'OptionA' | 'CorrectAnswer'>
  /** Why the recorded answer needs checking, if it does. */
  checkAnswer?: string
}

export const knownOptions = ({ fields }: PreparedQuestion): Letter[] => LETTERS.filter((letter) => fields[optionKey(letter)]?.trim())

export const GAPS = {
  answerOnly: { label: 'Only the answer is known', test: (question: PreparedQuestion) => knownOptions(question).length === 1 },
  more: { label: 'Some options missing', test: (question: PreparedQuestion) => knownOptions(question).length > 1 },
  check: { label: 'Check the answer', test: (question: PreparedQuestion) => !!question.checkAnswer },
}

export function describeGap(question: PreparedQuestion): string {
  const next = LETTERS[knownOptions(question).length]
  return next ? `Option ${next} is missing, and maybe more` : 'Check the options'
}

/** Prepared questions that aren't in SharePoint yet. */
export function pendingQuestions(prepared: PreparedQuestion[], inSharePoint: Question[]): PreparedQuestion[] {
  const ids = new Set(inSharePoint.map((question) => question.QuestionID.toLowerCase()))
  return prepared.filter(({ fields }) => !ids.has(fields.QuestionID.toLowerCase()))
}

/** The starting point for completing a question. One with a doubtful answer stays out of assessments until it's reviewed. */
export const draftFrom = ({ fields, checkAnswer }: PreparedQuestion): Question => ({
  ...blankQuestion,
  ...Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null)), // an empty option stays blank text
  Source: (fields.Source ?? '').replace(/\s*Incomplete – Options Required$/, ''),
  IsActive: !checkAnswer,
  ReviewRequired: !!checkAnswer,
})

export function validateCompletion(question: Question, prepared: PreparedQuestion, takenIds: ReadonlySet<string>): QuestionErrors {
  const errors = validateQuestion(question, takenIds)
  delete errors.Difficulty // the source doesn't give one, and SharePoint doesn't need it
  const known = knownOptions(prepared)
  const next = LETTERS[known.length]
  if (next && !question[optionKey(next)].trim()) errors[optionKey(next)] = `Enter the original option ${next}.`
  return errors
}
