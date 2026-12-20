import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeftIcon, ArrowRightIcon, FlagIcon, LayoutGridIcon, MaximizeIcon, MinimizeIcon, TimerIcon, XIcon } from 'lucide-react'
import { usePageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { EXAM, questionState, secondsLeft, warningFor } from '@/domain/exam'
import type { Question } from '@/domain/question'
import { responseTo } from '@/domain/session'
import type { Session, SessionAction } from '@/domain/session'
import { AnswerOptions } from '@/features/assessment/answer-options'
import { useLap } from '@/features/assessment/use-lap'
import { cn } from '@/lib/utils'
import { ExamNavigator } from './exam-navigator'
import { canFullScreen, enterFullScreen, leaveFullScreen, useIsFullScreen } from './full-screen'
import { SubmitDialog } from './submit-dialog'

interface ExamViewProps {
  session: Session
  questions: Question[]
  dispatch: (action: SessionAction) => void
  onFinish: (questionId: string, ms: number) => void
}

function useSecondsLeft(session: Session) {
  const [seconds, setSeconds] = useState(() => secondsLeft(session))
  const latest = useRef(session)
  useEffect(() => {
    latest.current = session
  })
  useEffect(() => {
    const tick = () => setSeconds(secondsLeft(latest.current))
    const timer = setInterval(tick, 250) // often enough that no second is skipped
    document.addEventListener('visibilitychange', tick) // browsers slow timers down in hidden tabs
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return seconds
}

const clock = (seconds: number) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`

export function ExamView({ session, questions, dispatch, onFinish }: ExamViewProps) {
  usePageTitle('Mock exam in progress')
  const total = questions.length
  const index = Math.min(session.current, total - 1)
  const question = questions[index]
  const id = question.QuestionID
  const { selected, marked = false } = responseTo(session, id)
  const answered = questions.filter((each) => questionState(session, each.QuestionID) === 'answered').length
  const nextUnanswered = [...questions.keys()]
    .map((step) => (index + 1 + step) % total)
    .find((each) => questionState(session, questions[each].QuestionID) !== 'answered')

  const seconds = useSecondsLeft(session)
  const warning = warningFor(seconds)
  const [dismissed, setDismissed] = useState<number>()
  const [submitting, setSubmitting] = useState(false)
  const [panelOpen, setPanelOpen] = useState(false)
  const isFullScreen = useIsFullScreen()
  const heading = useRef<HTMLHeadingElement>(null)
  const page = useRef<HTMLElement>(null)
  const lap = useLap((ms) => dispatch({ type: 'time', id, ms }))

  useEffect(() => {
    page.current?.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [id])

  useEffect(() => {
    if (seconds === 0) onFinish(id, lap())
  }, [seconds, id, lap, onFinish])

  const go = (to: number) => {
    setPanelOpen(false)
    if (to !== index) dispatch({ type: 'go', from: id, index: to, ms: lap() })
  }
  const navigator = <ExamNavigator session={session} questions={questions} index={index} nextUnanswered={nextUnanswered} onGo={go} />

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="shrink-0 border-b bg-card">
        <div className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-8">
          <div className="min-w-0 flex-1">
            <h1 className="text-sm leading-snug font-semibold text-pretty sm:text-base">{EXAM.title}</h1>
            <p className="text-xs text-muted-foreground">Mock exam</p>
          </div>
          <p
            role="timer"
            aria-label="Time remaining"
            className={cn(
              'flex items-center gap-2 rounded-md px-2.5 py-1.5 text-lg font-semibold tabular-nums',
              warning === undefined && 'bg-muted',
              warning === 15 && 'bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200',
              warning === 5 && 'bg-destructive/10 text-destructive',
            )}
          >
            <TimerIcon className="size-4" aria-hidden />
            {clock(seconds)}
          </p>
          {canFullScreen && (
            <Button
              variant="ghost"
              size="icon-lg"
              className="hidden sm:inline-flex"
              aria-label={isFullScreen ? 'Leave full screen' : 'Full screen'}
              onClick={isFullScreen ? leaveFullScreen : enterFullScreen}
            >
              {isFullScreen ? <MinimizeIcon /> : <MaximizeIcon />}
            </Button>
          )}
          <Button size="lg" variant="outline" className="hidden sm:inline-flex" onClick={() => setSubmitting(true)}>Submit exam</Button>
        </div>
        <div className="flex items-center justify-between gap-4 px-4 pb-3 text-sm tabular-nums sm:px-8">
          <span className="font-medium">Question {index + 1} of {total}</span>
          <span className="text-muted-foreground">{answered} answered</span>
        </div>
        <Progress value={(answered / total) * 100} aria-label="Questions answered" className="rounded-none bg-primary/12" />
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* Floats over the empty space at the end of the page, so nothing moves under the pointer when it appears. */}
        <div role="status" className="pointer-events-none absolute inset-x-4 bottom-3 z-10 flex justify-center">
          {warning !== undefined && warning !== dismissed && (
            <motion.div
              key={warning}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
              className="pointer-events-auto flex items-center gap-3 rounded-lg border bg-popover py-2 pr-2 pl-4 text-sm text-popover-foreground shadow-lg"
            >
              <span>
                <span className="font-medium">{warning} minutes or less left.</span> The exam submits itself when time runs out.
              </span>
              <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => setDismissed(warning)}><XIcon /></Button>
            </motion.div>
          )}
        </div>

        <main ref={page} className="min-w-0 flex-1 overflow-y-auto">
          <motion.div key={id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} className="mx-auto max-w-3xl space-y-7 px-4 pt-8 pb-24 sm:px-8 sm:pt-10">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-medium text-muted-foreground" aria-hidden>Question {index + 1}</span>
                <Button variant={marked ? 'secondary' : 'ghost'} aria-pressed={marked} onClick={() => dispatch({ type: 'mark', id })}>
                  <FlagIcon className={cn(marked && 'fill-current')} /> Mark for review
                </Button>
              </div>
              <h2 ref={heading} tabIndex={-1} className="text-lg leading-relaxed font-medium text-pretty whitespace-pre-line outline-none">
                {question.Question}
              </h2>
            </div>
            <AnswerOptions
              question={question}
              selected={selected}
              revealed={false}
              onSelect={(letter) => dispatch({ type: 'select', id, letter, multiple: question.QuestionType === 'Multiple Select' })}
            />
          </motion.div>
        </main>
        <aside className="hidden w-72 shrink-0 overflow-y-auto border-l bg-card p-5 lg:block">{navigator}</aside>
      </div>

      <footer className="flex shrink-0 items-center justify-between gap-2 border-t bg-card px-4 py-3 sm:px-8">
        <Button variant="outline" size="lg" className="max-sm:px-3" disabled={index === 0} onClick={() => go(index - 1)}><ArrowLeftIcon /> Previous</Button>
        <div className="flex gap-2 lg:hidden">
          <Sheet open={panelOpen} onOpenChange={setPanelOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon-lg" aria-label="Show all questions"><LayoutGridIcon /></Button>
            </SheetTrigger>
            <SheetContent side="right" aria-describedby={undefined} className="overflow-y-auto p-5">
              <SheetTitle>Questions</SheetTitle>
              {navigator}
            </SheetContent>
          </Sheet>
          <Button size="lg" variant="outline" className="px-3 sm:hidden" onClick={() => setSubmitting(true)}>Submit</Button>
        </div>
        <Button size="lg" className="max-sm:px-3" disabled={index === total - 1} onClick={() => go(index + 1)}>Next <ArrowRightIcon /></Button>
      </footer>

      <SubmitDialog
        open={submitting}
        onOpenChange={setSubmitting}
        total={total}
        answered={answered}
        marked={questions.filter((each) => responseTo(session, each.QuestionID).marked).length}
        onReview={() => nextUnanswered !== undefined && go(nextUnanswered)}
        onSubmit={() => onFinish(id, lap())}
      />
    </div>
  )
}
