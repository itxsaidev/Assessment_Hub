import { useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronDownIcon, CircleCheckIcon, CircleMinusIcon, CircleXIcon, FlagIcon } from 'lucide-react'
import { CountFilter } from '@/components/count-filter'
import { Card } from '@/components/ui/card'
import type { Question } from '@/domain/question'
import { outcomeOf, responseTo } from '@/domain/session'
import type { Outcome, Session } from '@/domain/session'
import { AnswerOptions, Explanation } from './answer-options'

interface Reviewed {
  question: Question
  outcome: Outcome
}

const OUTCOMES: Record<Outcome, { label: string; icon: ReactNode }> = {
  correct: { label: 'Correct', icon: <CircleCheckIcon className="size-5 text-success" role="img" aria-label="Correct" /> },
  incorrect: { label: 'Incorrect', icon: <CircleXIcon className="size-5 text-destructive" role="img" aria-label="Incorrect" /> },
  unanswered: { label: 'Not answered', icon: <CircleMinusIcon className="size-5 text-muted-foreground" role="img" aria-label="Not answered" /> },
}
const FILTERS = Object.fromEntries(
  Object.entries(OUTCOMES).map(([key, { label }]) => [key, { label, test: (item: Reviewed) => item.outcome === key }]),
)

/** Every question of a finished assessment, with the user's answer, the correct one and the explanation. */
export function AnswerList({ session, questions }: { session: Session; questions: Question[] }) {
  const [filter, setFilter] = useState('')
  const reviewed = questions.map((question): Reviewed => ({ question, outcome: outcomeOf(session, question) }))
  const visible = filter ? reviewed.filter(({ outcome }) => outcome === filter) : reviewed
  return (
    <section aria-labelledby="review-title" className="space-y-4">
      <h2 id="review-title" className="text-xl font-semibold tracking-tight">Review your answers</h2>
      <CountFilter label="Outcome" filters={FILTERS} items={reviewed} value={filter} onChange={setFilter} />
      {visible.length > 0 && (
        <Card className="gap-0 py-0">
          <ul className="divide-y">
            {visible.map(({ question, outcome }) => (
              <li key={question.QuestionID}>
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-4 outline-none sm:px-5 transition-colors hover:bg-accent/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                    <span className="mt-px shrink-0">{OUTCOMES[outcome].icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium text-pretty group-open:line-clamp-none group-open:whitespace-pre-line">{question.Question}</span>
                      <span className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                        {question.Domain}, {question.Topic}
                        {responseTo(session, question.QuestionID).marked && <span className="flex items-center gap-1"><FlagIcon className="size-3" aria-hidden /> Marked for review</span>}
                      </span>
                    </span>
                    <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
                  </summary>
                  <div className="space-y-5 px-4 pt-3 pb-6 sm:pr-5 sm:pl-13">
                    <AnswerOptions question={question} selected={outcome === 'unanswered' ? [] : responseTo(session, question.QuestionID).selected} revealed />
                    <Explanation question={question} />
                  </div>
                </details>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </section>
  )
}
