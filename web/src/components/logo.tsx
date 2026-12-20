import { APP_NAME } from '@/config'
import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('flex items-center gap-2.5', className)}>
      <img src="/favicon.svg" alt="" className="size-8" />
      <span className="text-[1.0625rem] font-semibold tracking-tight">{APP_NAME}</span>
    </span>
  )
}

/** Shown while the app works out who is signed in. */
export function SplashScreen() {
  return (
    <div className="bg-brand-dark flex min-h-dvh flex-col items-center justify-center gap-6 text-white" role="status" aria-label={`Loading ${APP_NAME}`}>
      <Logo className="scale-125" />
      <span className="h-1 w-28 overflow-hidden rounded-full bg-white/15">
        <span className="block h-full w-1/2 animate-slide rounded-full bg-white/80" />
      </span>
    </div>
  )
}
