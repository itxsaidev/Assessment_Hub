import { cn } from '@/lib/utils'

/** The user's initials. The name is always written next to it, so this is hidden from screen readers. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  const words = name.split(/\s+/).filter(Boolean)
  const initials = [words[0], words.length > 1 ? words[words.length - 1] : ''].map((word) => word?.[0] ?? '').join('').toUpperCase()
  return (
    <span aria-hidden className={cn('bg-brand flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white', className)}>
      {initials}
    </span>
  )
}
