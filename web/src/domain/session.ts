import { blankAnswer, blankAttempt } from './assessment'
import type { Answer, Attempt } from './assessment'
import { DOMAINS, formatAnswer, LETTERS, optionKey, parseAnswer } from './question'
import type { Letter, Question } from './question'

/** One question's progress. `submittedAt` is set once the answer is final. */
interface Response {
  selected: Letter[]
  submittedAt?: string
  ms: number
  /** The user wants to look at it again before submitting */
  marked?: boolean
}

/** An assessment in progress. It holds question IDs only, never correct answers. */
export interface Session {
  assessmentId: string
  questionIds: string[]
  current: number
  responses: Record<string, Response>
  startedAt: string
  completedAt?: string
  /** Time spent with the assessment on screen */
  ms: number
}

export type SessionAction =
  | { type: 'select'; id: string; letter: Letter; multiple: boolean }
  | { type: 'mark'; id: string }
  | { type: 'submit'; id: string; at: string; ms: number }
  | { type: 'go'; from: string; index: number; ms: number }
  | { type: 'time'; id: string; ms: number }
  /** `submitAll` makes every selected answer final, for assessments without a “Check answer” step. */
  | { type: 'finish'; id: string; at: string; ms: number; submitAll?: boolean }

export interface AssessmentRecord {
  attempt: Attempt
  answers: Answer[]
}

const unanswered: Response = { selected: [], ms: 0 }

export const responseTo = (session: Session, id: string): Response => session.responses[id] ?? unanswered

export const optionsOf = (question: Question) =>
  LETTERS.filter((letter) => question[optionKey(letter)].trim()).map((letter) => ({ letter, text: question[optionKey(letter)] }))

/** Every correct option and nothing else. There are no part marks. */
export const isCorrect = (question: Question, selected: Letter[]): boolean =>
  selected.length > 0 && formatAnswer(selected) === formatAnswer(parseAnswer(question.CorrectAnswer))

/** A random selection, in random order. */
export function pickQuestions<T>(questions: T[], count: number, random = Math.random): T[] {
  const pool = [...questions]
  for (let last = pool.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1))
    ;[pool[last], pool[other]] = [pool[other], pool[last]]
  }
  return pool.slice(0, count)
}

export const startSession = (questionIds: string[]): Session => ({
  assessmentId: crypto.randomUUID(),
  questionIds,
  current: 0,
  responses: {},
  startedAt: new Date().toISOString(),
  ms: 0,
})

/** Applies one step. Submitted answers and finished sessions can't change. */
export function updateSession(session: Session, action: SessionAction): Session {
  if (session.completedAt) return session
  if (action.type === 'select') {
    const response = responseTo(session, action.id)
    if (response.submittedAt) return session
    const others = response.selected.filter((letter) => letter !== action.letter)
    const selected = !action.multiple ? [action.letter] : others.length < response.selected.length ? others : [...others, action.letter]
    return { ...session, responses: { ...session.responses, [action.id]: { ...response, selected } } }
  }

  if (action.type === 'mark') {
    const response = responseTo(session, action.id)
    return { ...session, responses: { ...session.responses, [action.id]: { ...response, marked: !response.marked } } }
  }

  const id = action.type === 'go' ? action.from : action.id
  const response = responseTo(session, id)
  const timed: Session = {
    ...session,
    ms: session.ms + action.ms,
    // Time spent reading the explanation doesn't count towards the answer.
    responses: response.submittedAt ? session.responses : { ...session.responses, [id]: { ...response, ms: response.ms + action.ms } },
  }
  if (action.type === 'go') return { ...timed, current: action.index }
  if (action.type === 'finish') {
    const submit = (each: Response) => (each.submittedAt || each.selected.length === 0 ? each : { ...each, submittedAt: action.at })
    const responses = action.submitAll
      ? Object.fromEntries(Object.entries(timed.responses).map(([key, each]) => [key, submit(each)]))
      : timed.responses
    return { ...timed, responses, completedAt: action.at }
  }
  if (action.type === 'submit' && !response.submittedAt && response.selected.length > 0) {
    return { ...timed, responses: { ...timed.responses, [id]: { ...timed.responses[id], submittedAt: action.at } } }
  }
  return timed
}

export type Outcome = 'correct' | 'incorrect' | 'unanswered'

/** How a submitted answer turned out. An answer that was never submitted counts as unanswered. */
export function outcomeOf(session: Session, question: Question): Outcome {
  const { selected, submittedAt } = responseTo(session, question.QuestionID)
  if (!submittedAt) return 'unanswered'
  return isCorrect(question, selected) ? 'correct' : 'incorrect'
}

/** Correct answers out of every question asked in each domain, weakest first. */
export const scoreByDomain = (session: Session, questions: Question[]) =>
  DOMAINS.map((domain) => {
    const asked = questions.filter((question) => question.Domain === domain)
    const correct = asked.filter((question) => outcomeOf(session, question) === 'correct').length
    return { domain, total: asked.length, correct, percent: asked.length ? (correct / asked.length) * 100 : 0 }
  })
    .filter(({ total }) => total > 0)
    .sort((a, b) => a.percent - b.percent)

export type Result = ReturnType<typeof scoreSession>

export function scoreSession(session: Session, questions: Question[]) {
  const submitted = questions.filter((question) => responseTo(session, question.QuestionID).submittedAt)
  const correct = submitted.filter((question) => isCorrect(question, responseTo(session, question.QuestionID).selected)).length
  const percent = (of: number) => (of ? Math.round((correct / of) * 10_000) / 100 : 0)
  return {
    total: questions.length,
    answered: submitted.length,
    correct,
    incorrect: submitted.length - correct,
    unanswered: questions.length - submitted.length,
    /** Correct answers out of every question */
    score: percent(questions.length),
    /** Correct answers out of the questions answered */
    accuracy: percent(submitted.length),
  }
}

/** The SharePoint items for a finished session: one attempt, and one answer for each question answered. */
export function toRecord(
  session: Session,
  questions: Question[],
  about: Pick<Attempt, 'AssessmentName' | 'AssessmentMode'>,
  /** The domains the user chose to focus on, if any */
  domains: string[] = [],
): AssessmentRecord {
  const result = scoreSession(session, questions)
  return {
    attempt: {
      ...blankAttempt,
      ...about,
      AssessmentID: session.assessmentId,
      TotalQuestions: result.total,
      CorrectAnswers: result.correct,
      IncorrectAnswers: result.incorrect,
      Unanswered: result.unanswered,
      Score: result.score,
      TimeTaken: Math.round(session.ms / 1000),
      SelectedDomains: JSON.stringify(domains),
      SelectedTopics: '[]',
      StartedAt: session.startedAt,
      CompletedAt: session.completedAt ?? '',
      Status: 'Completed',
      QuestionIDs: JSON.stringify(questions.map((question) => question.QuestionID)),
    },
    answers: questions.flatMap((question) => {
      const { selected, submittedAt, ms, marked = false } = responseTo(session, question.QuestionID)
      if (!submittedAt) return []
      return {
        ...blankAnswer,
        ResponseID: `${session.assessmentId}-${question.QuestionID}`,
        AssessmentID: session.assessmentId,
        QuestionID: question.QuestionID,
        QuestionTextSnapshot: question.Question,
        SelectedAnswer: formatAnswer(selected),
        CorrectAnswer: formatAnswer(parseAnswer(question.CorrectAnswer)),
        IsCorrect: isCorrect(question, selected),
        IsMarkedForReview: marked,
        TimeSpent: Math.round(ms / 1000),
        Domain: question.Domain,
        Topic: question.Topic,
        ExplanationSnapshot: question.Explanation,
        AttemptedAt: submittedAt,
      }
    }),
  }
}
