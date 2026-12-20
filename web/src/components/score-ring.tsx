import { motion, useReducedMotion } from 'framer-motion'
import { formatPercent } from '@/lib/format'
import { cn } from '@/lib/utils'
import { CountUp } from './count-up'

/** A percentage as a ring. Set the size and colour with `className`. */
export function ScoreRing({ value, label, className }: { value: number; label: string; className?: string }) {
  const still = useReducedMotion()
  const circle = { cx: 60, cy: 60, r: 53, fill: 'none', stroke: 'currentColor', strokeWidth: 9 }
  return (
    <div className={cn('relative grid shrink-0 place-items-center', className)}>
      <svg viewBox="0 0 120 120" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle {...circle} opacity={0.18} />
        {value > 0 && (
          <motion.circle
            {...circle}
            strokeLinecap="round"
            initial={still ? false : { pathLength: 0 }}
            animate={{ pathLength: value / 100 }}
            transition={still ? { duration: 0 } : { duration: 1, ease: 'easeOut' }}
          />
        )}
      </svg>
      <div className="text-center">
        <p className="text-4xl font-semibold tracking-tight"><CountUp value={value} format={formatPercent} /></p>
        <p className="mt-0.5 text-xs opacity-80">{label}</p>
      </div>
    </div>
  )
}
