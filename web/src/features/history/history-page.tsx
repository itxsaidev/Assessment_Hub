import { useState } from 'react'
import { Link } from 'react-router'
import { CountFilter } from '@/components/count-filter'
import { PageHeader } from '@/components/page-header'
import { pageOf, Pager } from '@/components/pager'
import { EmptyState, ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import type { Attempt } from '@/domain/assessment'
import { useAttempts } from '@/features/assessment/queries'
import { AttemptTable } from './attempt-table'

export default function HistoryPage() {
  const attempts = useAttempts()
  const [mode, setMode] = useState('')
  const [page, setPage] = useState(0)

  const all = attempts.data ?? []
  const modes = [...new Set(all.map((attempt) => attempt.AssessmentMode))].filter(Boolean)
  const filters = Object.fromEntries(modes.map((each) => [each, { label: each, test: (attempt: Attempt) => attempt.AssessmentMode === each }]))
  const matching = mode ? all.filter((attempt) => attempt.AssessmentMode === mode) : all
  const { current, last, visible } = pageOf(matching, page)

  return (
    <div className="space-y-6">
      <PageHeader title="History">Every assessment you’ve taken. Open one to review your answers. Only your own are listed.</PageHeader>
      {attempts.isPending ? (
        <div role="status" aria-busy="true" aria-label="Loading your history">
          <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
      ) : !attempts.data ? (
        <Card>
          <ErrorState title="Your history didn’t load" error={attempts.error} onRetry={() => void attempts.refetch()} />
        </Card>
      ) : all.length === 0 ? (
        <Card>
          <EmptyState title="No assessments yet" action={<Button asChild size="lg"><Link to="/practice">Start a quick practice</Link></Button>}>
            When you finish a practice or a mock exam, its score and answers are kept here.
          </EmptyState>
        </Card>
      ) : (
        <>
          {modes.length > 1 && (
            <CountFilter
              label="Type"
              filters={filters}
              items={all}
              value={mode}
              onChange={(value) => {
                setMode(value)
                setPage(0)
              }}
            />
          )}
          <Card className="gap-0 py-0">
            <AttemptTable attempts={visible} />
          </Card>
          <Pager current={current} last={last} total={matching.length} onChange={setPage} />
        </>
      )}
    </div>
  )
}
