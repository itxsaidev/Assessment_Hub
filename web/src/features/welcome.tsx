import { useState } from 'react'
import type { ReactNode } from 'react'
import { motion } from 'framer-motion'
import { ArrowRightIcon, CheckIcon } from 'lucide-react'
import { signIn } from '@/auth/auth-client'
import { Logo } from '@/components/logo'
import { usePageTitle } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { configProblems } from '@/config'
import { certification } from '@/domain/certification'
import { cn } from '@/lib/utils'

function Frame({ children, picture }: { children: ReactNode; picture?: ReactNode }) {
  usePageTitle()
  return (
    <div className="bg-brand-dark relative flex min-h-dvh flex-col overflow-hidden p-6 text-sidebar-foreground sm:p-10">
      <Logo />
      <div className="my-auto grid items-center gap-16 py-16 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:pl-[5vw]">
        <main className="max-w-2xl">{children}</main>
        {picture}
      </div>
    </div>
  )
}

/** A picture of an exam question, running off the edge of the window. It's decoration: nothing in it is real. */
function ExamPicture() {
  return (
    <motion.div
      aria-hidden
      initial={{ opacity: 0, x: 40, rotate: 2 }}
      animate={{ opacity: 1, x: 0, rotate: 4 }}
      transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      className="hidden w-160 rounded-3xl bg-white p-9 shadow-2xl lg:block"
    >
      <div className="flex items-center justify-between">
        <span className="h-3 w-40 rounded-full bg-[oklch(0.24_0.055_318/0.2)]" />
        <span className="rounded-lg bg-[oklch(0.95_0.02_325)] px-4 py-2 text-2xl font-semibold text-[oklch(0.24_0.055_318)] tabular-nums">
          {certification.exam.minutes}:00
        </span>
      </div>
      <div className="mt-8 space-y-3.5">
        <span className="block h-4 w-full rounded-full bg-[oklch(0.24_0.055_318/0.85)]" />
        <span className="block h-4 w-3/5 rounded-full bg-[oklch(0.24_0.055_318/0.85)]" />
      </div>
      <div className="mt-9 space-y-3.5">
        {['w-1/2', 'w-2/3', 'w-2/5', 'w-3/5'].map((width, index) => (
          <div key={width} className={cn('flex items-center gap-4 rounded-xl border-2 p-5', index === 1 ? 'border-[#a03c98] bg-[#a03c98]/8' : 'border-[oklch(0.91_0.01_325)]')}>
            <span className={cn('flex size-6 items-center justify-center rounded-full', index === 1 ? 'bg-[#a03c98] text-white' : 'border-2 border-[oklch(0.8_0.02_325)]')}>
              {index === 1 && <CheckIcon className="size-4" strokeWidth={3} />}
            </span>
            <span className={cn('h-3 rounded-full', width, index === 1 ? 'bg-[#a03c98]/60' : 'bg-[oklch(0.24_0.055_318/0.2)]')} />
          </div>
        ))}
      </div>
    </motion.div>
  )
}

export function SignInPage({ error }: { error?: string }) {
  const [problem, setProblem] = useState(error)
  const [busy, setBusy] = useState(false)

  const start = () => {
    setBusy(true)
    setProblem(undefined)
    signIn().catch((reason: Error) => {
      setProblem(reason.message)
      setBusy(false)
    })
  }

  return (
    <Frame picture={<ExamPicture />}>
      <h1 className="text-5xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-6xl">Know you’re ready before exam day.</h1>
      <p className="mt-6 max-w-lg text-lg text-pretty text-sidebar-foreground/80">
        Practise for {certification.code}, {certification.provider} {certification.subject}, and see where you need more work. Your questions and results stay in your team’s SharePoint site.
      </p>
      <Button variant="inverse" size="lg" className="mt-9 h-12 px-6 text-base" onClick={start} disabled={busy}>
        {busy ? 'Opening Microsoft sign-in…' : 'Sign in with Microsoft'}
        {!busy && <ArrowRightIcon />}
      </Button>
      {problem && (
        <p role="alert" className="mt-5 max-w-lg rounded-lg bg-white/10 px-4 py-3 text-sm text-pretty">
          Sign-in didn’t work. {problem}
        </p>
      )}
    </Frame>
  )
}

export function SetupPage() {
  return (
    <Frame>
      <h1 className="text-4xl font-semibold tracking-tight">Finish setting up the app</h1>
      <p className="mt-4 max-w-lg text-pretty text-sidebar-foreground/80">
        These settings in <code>web/.env.local</code> are missing or not valid:
      </p>
      <ul className="mt-4 space-y-1 font-mono text-sm">
        {configProblems.map((name) => (
          <li key={name}>{name}</li>
        ))}
      </ul>
      <p className="mt-6 max-w-lg text-pretty text-sidebar-foreground/80">
        Fill them in, then restart the development server. <code>web/README.md</code> explains where each value comes from.
      </p>
    </Frame>
  )
}
