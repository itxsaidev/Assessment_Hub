import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { APP_NAME } from '@/config'

/** Names the page in the browser tab. Leave the title out for the app name alone. */
export function usePageTitle(title?: string) {
  useEffect(() => {
    document.title = title ? `${title} | ${APP_NAME}` : APP_NAME
  }, [title])
}

interface PageHeaderProps {
  title: string
  children?: ReactNode
  actions?: ReactNode
  /** Moves focus to the heading, for a page that replaces another without a link being followed */
  focus?: boolean
}

export function PageHeader({ title, children, actions, focus }: PageHeaderProps) {
  usePageTitle(title)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focus) heading.current?.focus({ preventScroll: true })
  }, [focus])
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <h1 ref={heading} tabIndex={focus ? -1 : undefined} className="text-3xl font-semibold tracking-tight text-balance outline-none">{title}</h1>
        {children && <div className="mt-1.5 max-w-prose text-pretty text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}
