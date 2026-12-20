import type { ReactNode } from 'react'
import { ExternalLinkIcon, LogOutIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTheme } from 'next-themes'
import { Link } from 'react-router'
import { signOut } from '@/auth/auth-client'
import { useUser } from '@/auth/auth-context'
import { Avatar } from '@/components/avatar'
import { PageHeader } from '@/components/page-header'
import { ErrorState } from '@/components/states'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { APP_NAME, APP_VERSION, config } from '@/config'
import { certification } from '@/domain/certification'
import { EXAM } from '@/domain/exam'
import { useAttempts } from '@/features/assessment/queries'
import { summarize } from '@/features/dashboard/stats'
import { canFullScreen } from '@/features/mock-exam/full-screen'
import { formatDate, formatDuration, formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { PRACTICE_LENGTHS, savePreferences, usePreferences } from './preferences'

const THEMES = [
  { value: 'light', label: 'Light', icon: SunIcon },
  { value: 'dark', label: 'Dark', icon: MoonIcon },
  { value: 'system', label: 'Match device', icon: MonitorIcon },
]

export default function ProfilePage() {
  const user = useUser()
  return (
    <div className="space-y-6">
      <PageHeader title="Profile and settings" />
      <Card className="gap-0 py-0">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-4 p-6 sm:px-8">
          <Avatar name={user.name} className="size-16 text-2xl" />
          <div className="min-w-0 flex-1 basis-48">
            <h2 className="text-xl font-semibold tracking-tight wrap-break-word">{user.name}</h2>
            <p className="text-sm wrap-break-word text-muted-foreground">{user.email}</p>
            <p className="mt-1 text-xs text-muted-foreground">Your name and email come from your Microsoft account.</p>
          </div>
          <Button variant="outline" size="lg" onClick={() => void signOut()}><LogOutIcon /> Sign out</Button>
        </div>
        <Statistics />
      </Card>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Settings />
        <About />
      </div>
    </div>
  )
}

function Statistics() {
  const attempts = useAttempts()
  if (attempts.isPending) {
    return <div className="border-t p-6 sm:px-8" role="status" aria-busy="true" aria-label="Loading your statistics"><Skeleton className="h-14 w-full" /></div>
  }
  if (!attempts.data) {
    return <div className="border-t"><ErrorState title="Your statistics didn’t load" error={attempts.error} onRetry={() => void attempts.refetch()} /></div>
  }
  const completed = attempts.data.filter((attempt) => attempt.Status === 'Completed')
  const summary = summarize(completed)
  if (!summary) {
    return (
      <p className="border-t p-6 text-sm text-muted-foreground sm:px-8">
        Your statistics appear here after your first assessment. <Link to="/practice" className="rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">Start a quick practice</Link>
      </p>
    )
  }
  const answered = completed.reduce((sum, attempt) => sum + attempt.CorrectAnswers + attempt.IncorrectAnswers, 0)
  const figures = [
    ['Assessments', summary.count.toLocaleString()],
    ['Questions answered', answered.toLocaleString()],
    ['Average score', formatPercent(summary.average)],
    ['Best score', formatPercent(summary.best)],
    ['Practice time', formatDuration(summary.seconds)],
    ['First assessment', formatDate(completed[completed.length - 1].StartedAt)],
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 border-t p-6 sm:grid-cols-3 sm:px-8 lg:grid-cols-6">
      {figures.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse justify-end">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-lg font-semibold tracking-tight tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Settings() {
  const userId = useUser().id
  const { theme = 'system', setTheme } = useTheme()
  const { practiceLength, fullScreenExam } = usePreferences(userId)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>Saved in this browser as soon as you change them.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <fieldset>
          <legend className="text-sm font-medium">Appearance</legend>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            {THEMES.map(({ value, label, icon: Icon }) => (
              <label
                key={value}
                className={cn(
                  'flex cursor-pointer flex-col items-center gap-2 rounded-xl border px-2 py-4 text-center text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50',
                  value === theme ? 'border-primary bg-primary/6 font-medium ring-1 ring-primary' : 'hover:border-primary/40 hover:bg-accent/50',
                )}
              >
                <input type="radio" name="theme" className="sr-only" checked={value === theme} onChange={() => setTheme(value)} />
                <Icon className={cn('size-5', value === theme ? 'text-primary' : 'text-muted-foreground')} aria-hidden />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <Setting id="practice-length" label="Usual practice length" hint="Chosen for you when you start a quick practice.">
          <Select value={String(practiceLength)} onValueChange={(value) => savePreferences(userId, { practiceLength: Number(value) })}>
            <SelectTrigger id="practice-length" className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRACTICE_LENGTHS.map((length) => <SelectItem key={length} value={String(length)}>{length} questions</SelectItem>)}
              <SelectItem value="0">All questions</SelectItem>
            </SelectContent>
          </Select>
        </Setting>
        {canFullScreen && (
          <Setting id="full-screen" label="Open mock exams in full screen" hint="You can leave full screen at any time.">
            <Switch id="full-screen" checked={fullScreenExam} onCheckedChange={(checked) => savePreferences(userId, { fullScreenExam: checked })} />
          </Setting>
        )}
      </CardContent>
    </Card>
  )
}

function Setting({ id, label, hint, children }: { id: string; label: string; hint: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-t pt-5">
      <div className="space-y-1">
        <Label htmlFor={id}>{label}</Label>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      {children}
    </div>
  )
}

function About() {
  const siteLink = (
    <a href={config.siteUrl} target="_blank" rel="noreferrer" className="rounded-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50">
      Stored in SharePoint <ExternalLinkIcon className="inline size-3.5 align-[-2px]" aria-label="(opens in a new tab)" />
    </a>
  )
  const facts: [string, ReactNode][] = [
    ['Certification', `${certification.code}, ${certification.provider} ${certification.subject}`],
    ['Mock exam', `${EXAM.questions} questions in ${EXAM.minutes} minutes`],
    ['Your results', siteLink],
    ['Version', APP_VERSION],
  ]
  return (
    <Card>
      <CardHeader>
        <CardTitle>About {APP_NAME}</CardTitle>
        <CardDescription>A practice tool. It isn’t made or endorsed by Microsoft.</CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="divide-y text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 py-3 first:pt-0 last:pb-0">
              <dt className="shrink-0 text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  )
}
