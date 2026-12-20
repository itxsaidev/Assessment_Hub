import type { Answer, Attempt } from './assessment'
import { blankQuestion, optionKey, parseAnswer } from './question'
import type { Letter, Question } from './question'
import type { Result, Session } from './session'

/** Stands in for an answer option that was deleted from the bank after the assessment. */
export const LOST_OPTION = 'This option is no longer in the question bank.'

/** The kind of assessment, unless its name says so already. */
export const typeNote = ({ AssessmentName, AssessmentMode }: Attempt): string =>
  AssessmentName.toLowerCase().startsWith(AssessmentMode.toLowerCase()) ? '' : AssessmentMode

/** The figures saved with an attempt, in the same form as those of an assessment that has just finished. */
export function resultOf(attempt: Attempt): Result {
  const answered = attempt.CorrectAnswers + attempt.IncorrectAnswers
  return {
    total: attempt.TotalQuestions,
    answered,
    correct: attempt.CorrectAnswers,
    incorrect: attempt.IncorrectAnswers,
    unanswered: attempt.Unanswered,
    score: attempt.Score,
    accuracy: answered ? Math.round((attempt.CorrectAnswers / answered) * 10_000) / 100 : 0,
  }
}

function questionIds(attempt: Attempt, answers: Answer[]): string[] {
  try {
    const ids: unknown = JSON.parse(attempt.QuestionIDs)
    if (Array.isArray(ids) && ids.length > 0) return ids.map(String)
  } catch {
    // Not written by this app
  }
  return answers.map((answer) => answer.QuestionID)
}

function recall(answer: Answer, selected: Letter[], current: Question | undefined): Question {
  const correct = parseAnswer(answer.CorrectAnswer)
  const question: Question = {
    ...(current ?? { ...blankQuestion, QuestionType: correct.length > 1 ? 'Multiple Select' : 'Single Select' }),
    QuestionID: answer.QuestionID,
    Question: answer.QuestionTextSnapshot || current?.Question || answer.QuestionID,
    CorrectAnswer: answer.CorrectAnswer,
    Explanation: answer.ExplanationSnapshot,
    Domain: answer.Domain,
    Topic: answer.Topic,
  }
  for (const letter of [...selected, ...correct]) {
    if (!question[optionKey(letter)].trim()) question[optionKey(letter)] = LOST_OPTION
  }
  return question
}

/**
 * Puts a saved attempt back together for review. The question, answers and explanation are those saved at the time.
 * SharePoint doesn't keep the options with an answer, so their wording comes from the question bank as it is now.
 */
export function recallAssessment(attempt: Attempt, answers: Answer[], bank: Question[]) {
  const ids = questionIds(attempt, answers)
  const answerTo = new Map(answers.map((answer) => [answer.QuestionID, answer]))
  const current = new Map(bank.map((question) => [question.QuestionID, question]))
  const session: Session = {
    assessmentId: attempt.AssessmentID,
    questionIds: ids,
    current: 0,
    responses: {},
    startedAt: attempt.StartedAt,
    completedAt: attempt.CompletedAt,
    ms: attempt.TimeTaken * 1000,
  }
  const questions = ids.flatMap((id) => {
    const answer = answerTo.get(id)
    if (!answer) return current.get(id) ?? []
    const selected = parseAnswer(answer.SelectedAnswer)
    session.responses[id] = { selected, submittedAt: answer.AttemptedAt, ms: answer.TimeSpent * 1000, marked: answer.IsMarkedForReview }
    return recall(answer, selected, current.get(id))
  })
  return { session, questions, /** Unanswered questions that were deleted since */ missing: ids.length - questions.length }
}
