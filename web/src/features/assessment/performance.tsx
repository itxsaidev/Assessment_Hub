import { Bar } from '@/components/bar'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EXAM, ranOutOfTime } from '@/domain/exam'
import type { Question } from '@/domain/question'
import { scoreByDomain } from '@/domain/session'
import type { Result, Session } from '@/domain/session'
import { formatPercent, plural } from '@/lib/format'

/** What the result means and where to study next. Nothing to compare means nothing to show. */
export function Performance({ session, questions, result, isExam }: { session: Session; questions: Question[]; result: Result; isExam: boolean }) {
  const domains = scoreByDomain(session, questions)
  if (domains.length === 0 || (domains.length === 1 && !isExam)) return null
  const weakest = domains[0]
  const strongest = domains[domains.length - 1]
  return (
    <Card>
      <CardHeader>
        <CardTitle>{result.score >= 80 ? 'Strong result' : result.score >= 60 ? 'Good progress' : 'More practice needed'}</CardTitle>
        <CardDescription className="max-w-prose text-pretty">
          {isExam && ranOutOfTime(session) && `Time ran out, so the exam was submitted for you after ${EXAM.minutes} minutes. `}
          {result.unanswered > 0 && `${plural(result.unanswered, 'unanswered question')} lowered your score. `}
          {weakest.percent < strongest.percent
            ? `You did best in ${strongest.domain}. Study ${weakest.domain} next, where you scored lowest.`
            : 'You scored the same in every domain.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div>
          <h3 className="text-sm font-medium">Score by domain, weakest first</h3>
          <ul className="mt-4 grid gap-x-10 gap-y-4 sm:grid-cols-2">
            {domains.map(({ domain, total, correct, percent }) => (
              <Bar key={domain} label={domain} value={`${correct} of ${total} (${formatPercent(percent)})`} share={percent / 100} />
            ))}
          </ul>
        </div>
        {isExam && (
          <p className="max-w-prose text-xs text-pretty text-muted-foreground">
            The real exam needs a scaled score of 700 out of 1,000, which isn’t the same as 70%. Use this result to track your progress, not to predict a pass.
          </p>
        )}
      </CardContent>
    </Card>
  )
}
