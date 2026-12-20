import { useState } from 'react'
import { ArrowRightIcon } from 'lucide-react'
import { Link, useSearchParams } from 'react-router'
import { useUser } from '@/auth/auth-context'
import { CountFilter } from '@/components/count-filter'
import { PageHeader } from '@/components/page-header'
import { EmptyState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DOMAINS } from '@/domain/question'
import type { Question } from '@/domain/question'
import { pickQuestions } from '@/domain/session'
import { PRACTICE_LENGTHS, usePreferences } from '@/features/profile/preferences'
import { plural } from '@/lib/format'
import { cn } from '@/lib/utils'

interface PracticeSetupProps {
  ready: Question[]
  /** `domain` is empty for a mix of all of them */
  onStart: (questions: Question[], domain: string) => void
}

export function PracticeSetup({ ready, onStart }: PracticeSetupProps) {
  const [params, setParams] = useSearchParams()
  const { practiceLength } = usePreferences(useUser().id)
  const [wanted, setWanted] = useState(practiceLength)

  // Only domains that have questions can be chosen. A link from the dashboard can name one.
  const domains = DOMAINS.filter((domain) => ready.some((question) => question.Domain === domain))
  const domain = domains.find((each) => each === params.get('domain')) ?? ''
  const filters = Object.fromEntries(domains.map((each) => [each, { label: each, test: (question: Question) => question.Domain === each }]))
  const pool = domain ? ready.filter((question) => question.Domain === domain) : ready
  const lengths = [...PRACTICE_LENGTHS.filter((length) => length < pool.length), pool.length]
  const length = lengths.includes(wanted) ? wanted : pool.length

  return (
    <div className="space-y-6">
      <PageHeader title="Quick practice">You see the answer and explanation after each question.</PageHeader>
      <Card className="gap-0 py-0">
        {ready.length === 0 ? (
          <EmptyState title="No questions are ready to practise" action={<Button asChild size="lg"><Link to="/questions">Open the question bank</Link></Button>}>
            Practice uses questions that are active and don’t need review. Turn some on in the question bank.
          </EmptyState>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              onStart(pickQuestions(pool, length), domain)
            }}
          >
            <div className="space-y-9 p-6 sm:p-8">
              {domains.length > 1 && (
                <section aria-labelledby="focus-title">
                  <h2 id="focus-title" className="font-semibold tracking-tight">What do you want to practise?</h2>
                  <p className="mt-1 mb-4 text-sm text-muted-foreground">{domain ? `Only questions about ${domain}` : 'A random mix from every domain'}</p>
                  <CountFilter label="Domain" filters={filters} items={ready} value={domain} onChange={(value) => setParams(value ? { domain: value } : {}, { replace: true })} />
                </section>
              )}
              <fieldset>
                <legend className="font-semibold tracking-tight">How many questions?</legend>
                <p className="mt-1 text-sm text-muted-foreground">{plural(pool.length, 'question')} ready to practise</p>
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {lengths.map((each) => (
                    <label
                      key={each}
                      className={cn(
                        'flex cursor-pointer flex-col rounded-xl border p-4 transition-[color,background-color,border-color,box-shadow] duration-150 has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                        each === length ? 'border-primary bg-primary/6 ring-1 ring-primary' : 'hover:border-primary/40 hover:bg-accent/50',
                      )}
                    >
                      <input type="radio" name="length" className="sr-only" checked={each === length} onChange={() => setWanted(each)} />
                      <span className="text-3xl font-semibold tracking-tight tabular-nums">{each.toLocaleString()}</span>
                      <span className="text-sm text-muted-foreground">{each === pool.length ? 'All questions' : 'questions'}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            <div className="flex justify-end border-t bg-muted/40 px-6 py-4 sm:px-8">
              <Button type="submit" size="lg">Start practice <ArrowRightIcon /></Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
