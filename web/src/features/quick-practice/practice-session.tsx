import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { motion } from 'framer-motion'
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon, CircleCheckIcon, CircleXIcon, XIcon } from 'lucide-react'
import { usePageTitle } from '@/components/page-header'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import type { Question } from '@/domain/question'
import { isCorrect, responseTo, scoreSession } from '@/domain/session'
import type { Session, SessionAction } from '@/domain/session'
import { AnswerOptions, Explanation } from '@/features/assessment/answer-options'
import { useLap } from '@/features/assessment/use-lap'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

interface PracticeSessionProps {
  name: string
  session: Session
  questions: Question[]
  dispatch: (action: SessionAction) => void
  onFinish: (questionId: string, ms: number) => void
  onDiscard: () => void
}

export function PracticeSession({ name, session, questions, dispatch, onFinish, onDiscard }: PracticeSessionProps) {
  usePageTitle(name)
  const index = Math.min(session.current, questions.length - 1)
  const question = questions[index]
  const id = question.QuestionID
  const { selected, submittedAt } = responseTo(session, id)
  const { answered, total, unanswered } = scoreSession(session, questions)
  const isOpen = (each: Question) => !responseTo(session, each.QuestionID).submittedAt
  const nextOpen = [...questions.keys()].map((step) => (index + 1 + step) % total).find((each) => isOpen(questions[each]))

  const [ending, setEnding] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const feedback = useRef<HTMLElement>(null)
  const justSubmitted = useRef(false)
  const lap = useLap((ms) => dispatch({ type: 'time', id, ms }))

  useEffect(() => {
    window.scrollTo({ top: 0 })
    heading.current?.focus({ preventScroll: true })
  }, [id])

  useEffect(() => {
    if (submittedAt && justSubmitted.current) feedback.current?.focus()
    justSubmitted.current = false
  }, [submittedAt])

  const go = (to: number) => dispatch({ type: 'go', from: id, index: to, ms: lap() })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (submittedAt || selected.length === 0) return
    justSubmitted.current = true
    dispatch({ type: 'submit', id, at: new Date().toISOString(), ms: lap() })
  }

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
          <Button variant="outline" size="lg" onClick={() => setEnding(true)}>End practice</Button>
        </div>
        <div className="space-y-2">
          <div className="flex justify-between text-sm text-muted-foreground tabular-nums">
            <span>Question {index + 1} of {total}</span>
            <span>{answered} answered</span>
          </div>
          <Progress value={(answered / total) * 100} aria-label="Questions answered" className="h-2 bg-primary/12" />
        </div>
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <Navigator session={session} questions={questions} index={index} onGo={go} />

        <Card className="gap-0 overflow-hidden py-0 lg:order-first">
          <motion.form key={id} onSubmit={submit} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2, ease: 'easeOut' }}>
            <div className="space-y-7 p-5 sm:p-8">
              <div>
                <p className="text-sm text-muted-foreground">{question.Domain}, {question.Topic}</p>
                <h2 ref={heading} tabIndex={-1} className="mt-2 max-w-prose text-lg leading-relaxed font-medium text-pretty whitespace-pre-line outline-none">
                  {question.Question}
                </h2>
              </div>
              <AnswerOptions
                question={question}
                selected={selected}
                revealed={!!submittedAt}
                onSelect={(letter) => dispatch({ type: 'select', id, letter, multiple: question.QuestionType === 'Multiple Select' })}
              />
              {submittedAt && <Feedback ref={feedback} question={question} correct={isCorrect(question, selected)} />}
            </div>

            <div className="flex items-center justify-between gap-2 border-t bg-muted/40 px-5 py-4 sm:px-8">
              <Button type="button" variant="ghost" size="lg" disabled={index === 0} onClick={() => go(index - 1)}>
                <ArrowLeftIcon /> Previous
              </Button>
              {submittedAt ? (
                <Button
                  key="next"
                  type="button"
                  size="lg"
                  // The second click of a double-click on “Check answer” lands here. Ignore it.
                  onClick={(event) => event.detail < 2 && (nextOpen === undefined ? onFinish(id, lap()) : go(nextOpen))}
                >
                  {nextOpen === undefined ? 'See results' : 'Next question'} <ArrowRightIcon />
                </Button>
              ) : (
                <div className="flex gap-2">
                  {index < total - 1 && <Button type="button" variant="outline" size="lg" onClick={() => go(index + 1)}>Skip</Button>}
                  <Button key="check" type="submit" size="lg" disabled={selected.length === 0}>Check answer</Button>
                </div>
              )}
            </div>
          </motion.form>
        </Card>
      </div>

      <AlertDialog open={ending} onOpenChange={setEnding}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End this practice?</AlertDialogTitle>
            <AlertDialogDescription>
              {answered === 0
                ? 'You haven’t answered any questions, so there’s nothing to save.'
                : unanswered === 0
                  ? 'You’ve answered every question. See your results, or discard them.'
                  : `${plural(unanswered, 'question')} ${unanswered === 1 ? 'isn’t' : 'aren’t'} answered and will lower your score. Discarding saves nothing.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep going</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={onDiscard}>Discard</AlertDialogAction>
            {answered > 0 && <AlertDialogAction onClick={() => onFinish(id, lap())}>See results</AlertDialogAction>}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function Feedback({ ref, question, correct }: { ref: React.Ref<HTMLElement>; question: Question; correct: boolean }) {
  return (
    <motion.section
      ref={ref}
      tabIndex={-1}
      aria-labelledby="feedback-title"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      className="scroll-mt-20 space-y-3 border-t pt-6 outline-none"
    >
      <h3 id="feedback-title" className={cn('flex items-center gap-2 font-semibold', correct ? 'text-success' : 'text-destructive')}>
        {correct ? <CircleCheckIcon className="size-5" aria-hidden /> : <CircleXIcon className="size-5" aria-hidden />}
        {correct ? 'Correct' : 'Not quite'}
      </h3>
      <Explanation question={question} />
    </motion.section>
  )
}

function Navigator({ session, questions, index, onGo }: { session: Session; questions: Question[]; index: number; onGo: (index: number) => void }) {
  const current = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    // On a phone the numbers scroll sideways, so keep the current one in view.
    const button = current.current
    const strip = button?.parentElement
    if (button && strip) strip.scrollTo({ left: button.offsetLeft - strip.clientWidth / 2 + button.clientWidth / 2, behavior: 'smooth' })
  }, [index])
  return (
    <nav aria-label="Questions" className="relative -mx-4 flex gap-2 overflow-x-auto px-4 py-1 sm:mx-0 sm:px-1 lg:sticky lg:top-10 lg:grid lg:grid-cols-5 lg:overflow-visible">
      {questions.map((question, number) => {
        const { selected, submittedAt } = responseTo(session, question.QuestionID)
        const correct = !!submittedAt && isCorrect(question, selected)
        return (
          <button
            key={question.QuestionID}
            ref={number === index ? current : undefined}
            type="button"
            aria-label={`Question ${number + 1}, ${submittedAt ? (correct ? 'correct' : 'incorrect') : 'not answered'}`}
            aria-current={number === index ? 'step' : undefined}
            onClick={() => number !== index && onGo(number)}
            className={cn(
              'relative flex size-10 shrink-0 items-center justify-center rounded-lg border bg-card text-sm font-medium tabular-nums outline-none transition-colors hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50',
              submittedAt && (correct ? 'border-success/50 bg-success/10 text-success' : 'border-destructive/50 bg-destructive/10 text-destructive'),
              number === index && 'border-primary ring-2 ring-primary/30',
            )}
          >
            {number + 1}
            {submittedAt && (correct ? <CheckIcon className="absolute right-0.5 bottom-0.5 size-3" aria-hidden /> : <XIcon className="absolute right-0.5 bottom-0.5 size-3" aria-hidden />)}
          </button>
        )
      })}
    </nav>
  )
}
