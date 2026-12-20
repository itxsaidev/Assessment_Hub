import { Link } from 'react-router'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { Attempt } from '@/domain/assessment'
import { resultOf, typeNote } from '@/domain/history'
import { formatDateTime, formatDuration, formatPercent } from '@/lib/format'

/** One row for each attempt. A completed one opens its answers. `brief` leaves out the details the dashboard doesn't need. */
export function AttemptTable({ attempts, brief }: { attempts: Attempt[]; brief?: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-5">Assessment</TableHead>
          <TableHead className="hidden sm:table-cell">Date and time</TableHead>
          <TableHead className="hidden text-right sm:table-cell">Correct</TableHead>
          {!brief && <TableHead className="hidden text-right lg:table-cell">Accuracy</TableHead>}
          <TableHead className="hidden text-right md:table-cell">Duration</TableHead>
          {!brief && <TableHead className="hidden pl-6 md:table-cell">Status</TableHead>}
          <TableHead className="pr-5 text-right">Score</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {attempts.map((attempt) => (
          <TableRow key={attempt.AssessmentID} className="relative">
            <TableCell className="py-3.5 pl-5 whitespace-normal">
              {attempt.Status === 'Completed' ? (
                <Link
                  to={`/history/${encodeURIComponent(attempt.AssessmentID)}`}
                  className="font-medium outline-none after:absolute after:inset-0 focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
                >
                  {attempt.AssessmentName}
                </Link>
              ) : (
                <span className="font-medium">{attempt.AssessmentName}</span>
              )}
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {typeNote(attempt)}
                <span className="block sm:hidden">
                  {formatDateTime(attempt.StartedAt)}
                  <span className="block">
                    {attempt.CorrectAnswers} of {attempt.TotalQuestions} correct, {formatDuration(attempt.TimeTaken)}
                    {!brief && attempt.Status !== 'Completed' && `, ${attempt.Status.toLowerCase()}`}
                  </span>
                </span>
              </span>
            </TableCell>
            <TableCell className="hidden sm:table-cell">{formatDateTime(attempt.StartedAt)}</TableCell>
            <TableCell className="hidden text-right tabular-nums sm:table-cell">{attempt.CorrectAnswers} of {attempt.TotalQuestions}</TableCell>
            {!brief && <TableCell className="hidden text-right tabular-nums lg:table-cell">{formatPercent(resultOf(attempt).accuracy)}</TableCell>}
            <TableCell className="hidden text-right tabular-nums md:table-cell">{formatDuration(attempt.TimeTaken)}</TableCell>
            {!brief && (
              <TableCell className="hidden pl-6 md:table-cell">
                <Badge variant={attempt.Status === 'Completed' ? 'success' : 'secondary'}>{attempt.Status || 'Unknown'}</Badge>
              </TableCell>
            )}
            <TableCell className="pr-5 text-right text-base font-semibold tabular-nums">{formatPercent(attempt.Score)}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
