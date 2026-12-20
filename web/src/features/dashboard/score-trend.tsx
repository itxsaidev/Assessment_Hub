import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Attempt } from '@/domain/assessment'
import { formatDate, formatPercent, formatShortDate } from '@/lib/format'

/** Scores of the given attempts, oldest first, against the latest target. */
export default function ScoreTrend({ attempts, target }: { attempts: Attempt[]; target: number }) {
  // Look dates up by ID: when labels are skipped on narrow screens, Recharts' tick index no longer matches the data.
  const startedAt = new Map(attempts.map((attempt) => [attempt.AssessmentID, attempt.StartedAt]))
  return (
    <div className="h-64" role="img" aria-label={`Scores for your last ${attempts.length} assessments, from ${formatPercent(attempts[0].Score)} to ${formatPercent(attempts[attempts.length - 1].Score)}. The table below lists them.`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={attempts} margin={{ top: 8, right: target > 0 ? 52 : 16, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="score-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.22} />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="AssessmentID"
            tickFormatter={(id: string) => formatShortDate(startedAt.get(id) ?? '')}
            tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
            tickMargin={8}
            minTickGap={24}
          />
          <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(value) => `${value}%`} tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} tickLine={false} axisLine={false} width={52} />
          {target > 0 && (
            <ReferenceLine
              y={target}
              stroke="var(--muted-foreground)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: 'Target', position: 'right', fill: 'var(--muted-foreground)', fontSize: 12 }}
            />
          )}
          <Tooltip
            cursor={{ stroke: 'var(--muted-foreground)', strokeWidth: 1 }}
            content={({ active, payload }) => {
              const attempt = payload?.[0]?.payload as Attempt | undefined
              if (!active || !attempt) return null
              return (
                <div className="rounded-lg border bg-popover px-3 py-2 text-sm text-popover-foreground shadow-md">
                  <p className="font-semibold tabular-nums">{formatPercent(attempt.Score)}</p>
                  <p>{attempt.AssessmentName}</p>
                  <p className="text-muted-foreground">
                    {formatDate(attempt.StartedAt)}
                    {target > 0 && `, target ${formatPercent(target)}`}
                  </p>
                </div>
              )
            }}
          />
          <Area dataKey="Score" stroke="none" fill="url(#score-fill)" isAnimationActive={false} activeDot={false} />
          <Line
            dataKey="Score"
            stroke="var(--chart-1)"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
            isAnimationActive={false}
            dot={{ r: 4, fill: 'var(--chart-1)', stroke: 'var(--card)', strokeWidth: 2 }}
            activeDot={{ r: 6, fill: 'var(--chart-1)', stroke: 'var(--card)', strokeWidth: 2 }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
