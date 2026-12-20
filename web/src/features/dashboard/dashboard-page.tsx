import { lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import { ArrowRightIcon } from 'lucide-react'
import { Link } from 'react-router'
import { useUser } from '@/auth/auth-context'
import { Bar } from '@/components/bar'
import { CountUp } from '@/components/count-up'
import { usePageTitle } from '@/components/page-header'
import { ScoreRing } from '@/components/score-ring'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Attempt } from '@/domain/assessment'
import { useAnswers, useAttempts } from '@/features/assessment/queries'
import { AttemptTable } from '@/features/history/attempt-table'
import { useQuestions } from '@/features/question-bank/queries'
import { formatDuration, formatPercent, plural } from '@/lib/format'
import { cn } from '@/lib/utils'
import { Activity } from './activity'
import { accuracyByDomain, activeByDomain, describeProgress, rankTopics, summarize } from './stats'
import type { DomainAccuracy, TopicAccuracy } from './stats'

// The charting library is large, so the rest of the page doesn't wait for it.
const ScoreTrend = lazy(() => import('./score-trend'))

const RECENT = 10
const ROWS = 5

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  return hour < 18 ? 'Good afternoon' : 'Good evening'
}

export default function DashboardPage() {
  usePageTitle()
  const attempts = useAttempts()
  const completed = attempts.data?.filter((attempt) => attempt.Status === 'Completed')
  const recent = completed?.slice(0, RECENT) ?? []
  const answers = useAnswers(recent.map((attempt) => attempt.AssessmentID))
  const domains = accuracyByDomain(answers.data ?? [])
  const basis = recent.length === 1 ? 'From your latest assessment' : `From your last ${recent.length} assessments`

  return (
    <div className="space-y-6">
      <Hero completed={completed} domains={domains} describing={attempts.isPending || (recent.length > 0 && answers.isPending)} />
      <Figures completed={completed} isPending={attempts.isPending} />

      {attempts.isPending ? (
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]" role="status" aria-busy="true" aria-label="Loading your results">
          <Skeleton className="h-96 rounded-2xl" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : !attempts.data ? (
        <Card>
          <ErrorState title="Your results didn’t load" error={attempts.error} onRetry={() => void attempts.refetch()} />
        </Card>
      ) : recent.length === 0 ? (
        <Card>
          <EmptyState
            title="Your progress starts with your first assessment"
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button asChild size="lg"><Link to="/practice">Start a quick practice</Link></Button>
                <Button asChild size="lg" variant="outline"><Link to="/questions">Open the question bank</Link></Button>
              </div>
            }
          >
            Scores, trends and your weakest domains appear here once you complete one.
          </EmptyState>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <ScoreProgression recent={recent} />
            <AnswersCard title="Accuracy by domain" description={`${basis}, weakest first`} answers={answers} isEmpty={domains.length === 0}>
              <ul className="space-y-5">
                {domains.map((row) => (
                  <Bar key={row.domain} label={row.domain} value={formatPercent(row.percent)} share={row.percent / 100} title={`${row.correct} of ${row.answered} correct`} />
                ))}
              </ul>
            </AnswersCard>
          </div>

          <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
            <AnswersCard title="Your topics" description={`${basis}. A topic needs at least two answers.`} answers={answers}>
              <Topics {...rankTopics(answers.data ?? [])} />
            </AnswersCard>
            <Activity attempts={completed ?? []} />
          </div>

          <Card className="gap-0 pb-0">
            <CardHeader className="pb-3">
              <CardTitle>Recent assessments</CardTitle>
              <CardAction>
                <Button asChild variant="ghost" size="sm"><Link to="/history">See all <ArrowRightIcon /></Link></Button>
              </CardAction>
            </CardHeader>
            <AttemptTable attempts={recent.slice(0, ROWS)} brief />
          </Card>
        </>
      )}
      <BankCoverage />
    </div>
  )
}

function Hero({ completed, domains, describing }: { completed: Attempt[] | undefined; domains: DomainAccuracy[]; describing: boolean }) {
  const firstName = useUser().name.split(' ')[0]
  const latest = completed?.[0]
  const weakest = domains.length > 0 && domains[0].percent < 100 ? domains[0].domain : undefined
  return (
    <header className="bg-brand-dark flex items-center justify-between gap-8 overflow-hidden rounded-3xl p-6 text-sidebar-foreground shadow-card sm:p-9">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">{greeting()}, {firstName}</h1>
        <div className="mt-3 max-w-xl text-pretty text-sidebar-foreground/80 sm:min-h-12">
          {describing ? (
            <span className="block h-5 w-64 max-w-full animate-pulse rounded bg-white/10" />
          ) : completed ? (
            <p>{latest ? describeProgress(completed, domains) : 'Practise a few questions a day and you’ll see where you stand before the exam.'}</p>
          ) : null}
        </div>
        {latest && (
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Button asChild variant="inverse" size="lg"><Link to="/practice">Start practising <ArrowRightIcon /></Link></Button>
            {weakest && (
              <Button asChild variant="inverse-outline" size="lg"><Link to={`/practice?domain=${encodeURIComponent(weakest)}`}>Practise {weakest}</Link></Button>
            )}
          </div>
        )}
      </div>
      {latest && <ScoreRing value={latest.Score} label="Latest score" className="hidden size-40 text-sidebar-primary sm:grid [&_p]:text-sidebar-foreground" />}
    </header>
  )
}

const COLUMNS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  6: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6',
}

/** The figures that SharePoint can give right now. One that failed to load is left out, and its own card explains why. */
function Figures({ completed, isPending }: { completed: Attempt[] | undefined; isPending: boolean }) {
  const questions = useQuestions()
  const summary = completed && summarize(completed)
  const loading = <Skeleton className="h-8 w-16" />
  const figures: [string, ReactNode][] = []
  if (questions.isPending || questions.data) {
    figures.push(
      ['Total questions', questions.data ? <CountUp value={questions.data.length} /> : loading],
      ['Active questions', questions.data ? <CountUp value={questions.data.filter((question) => question.IsActive).length} /> : loading],
    )
  }
  if (isPending || completed) figures.push(['Assessments completed', completed ? <CountUp value={completed.length} /> : loading])
  if (isPending || summary) {
    figures.push(
      ['Average score', summary ? <CountUp value={summary.average} format={formatPercent} /> : loading],
      ['Best score', summary ? <CountUp value={summary.best} format={formatPercent} /> : loading],
      ['Practice time', summary ? formatDuration(summary.seconds) : loading],
    )
  }
  if (figures.length === 0) return null
  return (
    // The gaps show the background through them, which draws the lines between the figures however they wrap.
    <dl className={cn('grid gap-px overflow-hidden rounded-2xl bg-border shadow-card ring-1 ring-foreground/8', COLUMNS[figures.length])}>
      {figures.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end bg-card p-4 sm:p-5">
          <dt className="mt-1 text-sm text-muted-foreground">{label}</dt>
          <dd className="text-2xl font-semibold tracking-tight sm:text-3xl">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function ScoreProgression({ recent }: { recent: Attempt[] }) {
  const target = recent[0].TargetScore
  return (
    <Card>
      <CardHeader>
        <CardTitle>Score progression</CardTitle>
        <CardDescription>
          {recent.length === 1 ? 'Your first assessment' : `Your last ${recent.length} assessments`}
          {target > 0 && `, target ${formatPercent(target)}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {recent.length === 1 ? (
          <div className="flex h-64 flex-col items-center justify-center text-center">
            <p className="text-5xl font-semibold tracking-tight text-primary tabular-nums">{formatPercent(recent[0].Score)}</p>
            <p className="mt-3 max-w-60 text-sm text-pretty text-muted-foreground">Finish another assessment to see how your score changes.</p>
          </div>
        ) : (
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <ScoreTrend attempts={recent.toReversed()} target={target} />
          </Suspense>
        )}
      </CardContent>
    </Card>
  )
}

/** A card about the answers, which load after the attempts do. */
function AnswersCard({ title, description, answers, isEmpty, children }: {
  title: string
  description: string
  answers: ReturnType<typeof useAnswers>
  isEmpty?: boolean
  children: ReactNode
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {answers.isPending ? (
          <Skeleton className="h-52 w-full" />
        ) : !answers.data ? (
          <ErrorState title="Your answers didn’t load" error={answers.error} onRetry={() => void answers.refetch()} />
        ) : isEmpty ? (
          <p className="text-sm text-muted-foreground">No answers are recorded for these assessments.</p>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  )
}

function Topics({ weak, strong }: { weak: TopicAccuracy[]; strong: TopicAccuracy[] }) {
  const groups = [
    { title: 'Work on these', rows: weak, none: 'No topic is below 60%.' },
    { title: 'Going well', rows: strong, none: 'No topic has reached 80% yet.' },
  ]
  return (
    <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
      {groups.map(({ title, rows, none }) => (
        <div key={title}>
          <h3 className="text-sm font-medium">{title}</h3>
          {rows.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{none}</p>
          ) : (
            <ul className="mt-2 divide-y text-sm">
              {rows.map(({ topic, correct, answered, percent }) => (
                <li key={topic} className="flex items-baseline justify-between gap-4 py-2.5">
                  <span className="min-w-0 wrap-break-word">
                    {topic}
                    <span className="block text-xs text-muted-foreground tabular-nums">{correct} of {answered} correct</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatPercent(percent)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  )
}

function BankCoverage() {
  const questions = useQuestions()
  const rows = activeByDomain(questions.data ?? [])
  const most = Math.max(1, ...rows.map((row) => row.count))
  const total = rows.reduce((sum, row) => sum + row.count, 0)

  return (
    <Card>
      <CardHeader>
        <CardTitle>Question bank coverage</CardTitle>
        {questions.data && <CardDescription>{plural(total, 'active question')} across the five domains</CardDescription>}
      </CardHeader>
      <CardContent>
        {questions.isPending ? (
          <Skeleton className="h-28 w-full" />
        ) : !questions.data ? (
          <ErrorState title="The question bank didn’t load" error={questions.error} onRetry={() => void questions.refetch()} />
        ) : (
          <ul className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {rows.map((row) => (
              <Bar key={row.domain} label={row.domain} value={row.count.toLocaleString()} share={row.count / most} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
