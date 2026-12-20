import { useLayoutEffect, useRef } from 'react'
import { animate, useReducedMotion } from 'framer-motion'

/** A number that counts up to its value. It writes to the page directly, so the rest of the page doesn't re-render. */
export function CountUp({ value, format = (each) => Math.round(each).toLocaleString() }: { value: number; format?: (value: number) => string }) {
  const node = useRef<HTMLSpanElement>(null)
  const shown = useRef(0)
  const formatter = useRef(format)
  const still = useReducedMotion()

  useLayoutEffect(() => {
    const show = (each: number) => {
      shown.current = each
      if (node.current) node.current.textContent = formatter.current(each)
    }
    if (still) return show(value)
    show(shown.current)
    const counting = animate(shown.current, value, { duration: 0.8, ease: 'easeOut', onUpdate: show })
    return () => counting.stop()
  }, [value, still])

  return <span ref={node} className="tabular-nums">{format(value)}</span>
}
