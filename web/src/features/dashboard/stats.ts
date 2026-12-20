import type { Answer, Attempt } from '@/domain/assessment'
import { DOMAINS } from '@/domain/question'
import type { Domain, Question } from '@/domain/question'
import { formatPercent, plural } from '@/lib/format'

/** Summary of completed attempts, or null when there are none to summarise. */
export function summarize(completed: Attempt[]) {
  if (completed.length === 0) return null
  const scores = completed.map((attempt) => attempt.Score)
  return {
    count: completed.length,
    average: scores.reduce((sum, score) => sum + score, 0) / scores.length,
    best: Math.max(...scores),
    seconds: completed.reduce((sum, attempt) => sum + attempt.TimeTaken, 0),
  }
}

interface Accuracy {
  answered: number
  correct: number
  percent: number
}
export type DomainAccuracy = Accuracy & { domain: Domain }
export type TopicAccuracy = Accuracy & { topic: string }

function accuracy(answers: Answer[]): Accuracy {
  const correct = answers.filter((answer) => answer.IsCorrect).length
  return { answered: answers.length, correct, percent: answers.length ? (correct / answers.length) * 100 : 0 }
}

/** Share of answers that were correct, for each domain with at least one answer. Weakest first. */
export function accuracyByDomain(answers: Answer[]): DomainAccuracy[] {
  return DOMAINS.map((domain) => ({ domain, ...accuracy(answers.filter((answer) => answer.Domain === domain)) }))
    .filter((row) => row.answered > 0)
    .sort((a, b) => a.percent - b.percent)
}

const ENOUGH_ANSWERS = 2 // one answer says too little about a topic
const WEAK_BELOW = 60
const STRONG_FROM = 80
const TOPICS_SHOWN = 5

/** The topics to work on, weakest first, and the ones going well, strongest first. */
export function rankTopics(answers: Answer[]): { weak: TopicAccuracy[]; strong: TopicAccuracy[] } {
  const topics = [...new Set(answers.map((answer) => answer.Topic))]
    .filter(Boolean)
    .map((topic) => ({ topic, ...accuracy(answers.filter((answer) => answer.Topic === topic)) }))
    .filter(({ answered }) => answered >= ENOUGH_ANSWERS)
  return {
    weak: topics.filter(({ percent }) => percent < WEAK_BELOW).sort((a, b) => a.percent - b.percent || b.answered - a.answered).slice(0, TOPICS_SHOWN),
    strong: topics.filter(({ percent }) => percent >= STRONG_FROM).sort((a, b) => b.percent - a.percent || b.answered - a.answered).slice(0, TOPICS_SHOWN),
  }
}

export function activeByDomain(questions: Question[]) {
  return DOMAINS.map((domain) => ({
    domain,
    count: questions.filter((question) => question.IsActive && question.Domain === domain).length,
  }))
}

const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** Questions answered on each of the last `days` days, oldest first and ending today. */
export function recentActivity(attempts: Attempt[], days: number, now = new Date()) {
  const answeredOn = new Map<number, number>()
  for (const attempt of attempts) {
    const day = dayOf(new Date(attempt.CompletedAt || attempt.StartedAt)).getTime()
    answeredOn.set(day, (answeredOn.get(day) ?? 0) + attempt.CorrectAnswers + attempt.IncorrectAnswers)
  }
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1 - index))
    return { date, answered: answeredOn.get(date.getTime()) ?? 0 }
  })
}

/** What the latest result says, in a sentence or two. Attempts are newest first, domains weakest first. */
export function describeProgress(completed: Attempt[], domains: DomainAccuracy[]): string {
  const [latest, previous] = completed
  if (!latest) return ''
  const score = formatPercent(latest.Score)
  const change = previous ? Math.round(latest.Score) - Math.round(previous.Score) : 0
  const result = !previous
    ? `You scored ${score} in your first assessment.`
    : change === 0
      ? `You scored ${score} in your latest assessment, the same as the one before.`
      : `You scored ${score} in your latest assessment, ${plural(Math.abs(change), 'point')} ${change > 0 ? 'higher' : 'lower'} than the one before.`
  const weakest = domains[0]
  const strongest = domains[domains.length - 1]
  if (!weakest || weakest.percent === strongest.percent) return result
  return `${result} ${weakest.domain} needs the most work, at ${formatPercent(weakest.percent)} correct.`
}
