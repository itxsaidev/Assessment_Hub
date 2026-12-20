import { FlagIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { questionState } from '@/domain/exam'
import type { QuestionState } from '@/domain/exam'
import type { Question } from '@/domain/question'
import { responseTo } from '@/domain/session'
import type { Session } from '@/domain/session'
import { cn } from '@/lib/utils'

const STATES: Record<QuestionState, { label: string; className: string }> = {
  answered: { label: 'Answered', className: 'border-primary bg-primary text-primary-foreground' },
  visited: {
    label: 'Visited, not answered',
    className: 'border-2 border-dashed border-amber-600 bg-amber-100 text-amber-900 dark:border-amber-300 dark:bg-amber-400/15 dark:text-amber-200',
  },
  new: { label: 'Not visited', className: 'bg-background' },
}
const CURRENT = 'ring-2 ring-foreground ring-offset-2 ring-offset-card'

interface ExamNavigatorProps {
  session: Session
  questions: Question[]
  index: number
  nextUnanswered: number | undefined
  onGo: (index: number) => void
}

export function ExamNavigator({ session, questions, index, nextUnanswered, onGo }: ExamNavigatorProps) {
  const states = questions.map((question) => questionState(session, question.QuestionID))
  const marked = questions.map((question) => !!responseTo(session, question.QuestionID).marked)
  return (
    <nav aria-label="Questions" className="space-y-5 lg:space-y-4">
      <div className="grid grid-cols-5 gap-2.5 lg:gap-1.5">
        {states.map((state, number) => (
          <button
            key={questions[number].QuestionID}
            type="button"
            aria-label={`Question ${number + 1}, ${STATES[state].label.toLowerCase()}${marked[number] ? ', marked for review' : ''}`}
            aria-current={number === index ? 'step' : undefined}
            onClick={() => onGo(number)}
            className={cn(
              'relative flex h-10 items-center justify-center rounded-md border text-sm font-medium tabular-nums outline-none transition-colors lg:h-8 focus-visible:ring-3 focus-visible:ring-ring/50',
              STATES[state].className,
              number === index && CURRENT,
            )}
          >
            {number + 1}
            {marked[number] && (
              <span className="absolute -top-1.5 -right-1.5 flex size-4.5 items-center justify-center rounded-full bg-foreground text-background">
                <FlagIcon className="size-2.5 fill-current" aria-hidden />
              </span>
            )}
          </button>
        ))}
      </div>
      <Button variant="outline" className="w-full" disabled={nextUnanswered === undefined} onClick={() => nextUnanswered !== undefined && onGo(nextUnanswered)}>
        Next unanswered question
      </Button>
      <dl className="space-y-2 text-sm lg:space-y-1.5">
        {Object.entries(STATES).map(([key, { label, className }]) => (
          <div key={key} className="flex items-center gap-3">
            <span className={cn('size-5 rounded border', className)} aria-hidden />
            <dt className="flex-1">{label}</dt>
            <dd className="text-muted-foreground tabular-nums">{states.filter((state) => state === key).length}</dd>
          </div>
        ))}
        <div className="flex items-center gap-3">
          <span className={cn('size-5 scale-80 rounded border', CURRENT)} aria-hidden />
          <dt className="flex-1">Current question</dt>
          <dd className="text-muted-foreground tabular-nums">{index + 1}</dd>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex size-5 items-center justify-center" aria-hidden><FlagIcon className="size-4 fill-current" /></span>
          <dt className="flex-1">Marked for review</dt>
          <dd className="text-muted-foreground tabular-nums">{marked.filter(Boolean).length}</dd>
        </div>
      </dl>
    </nav>
  )
}
