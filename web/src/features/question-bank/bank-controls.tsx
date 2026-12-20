import prepared from 'virtual:prepared-questions'
import { SearchIcon } from 'lucide-react'
import { NavLink } from 'react-router'
import { Input } from '@/components/ui/input'
import { pendingQuestions } from '@/domain/preparation'
import { cn } from '@/lib/utils'
import { useQuestions } from './queries'

/** Switches between the SharePoint list and the questions still being prepared. Hidden when nothing is prepared. */
export function BankTabs() {
  const questions = useQuestions().data
  if (prepared.length === 0) return null
  const tabs = [
    { to: '/questions', label: 'In SharePoint', count: questions?.length },
    { to: '/questions/to-complete', label: 'To complete', count: questions && pendingQuestions(prepared, questions).length },
  ]
  return (
    <nav aria-label="Question bank" className="flex gap-6 border-b">
      {tabs.map(({ to, label, count }) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            cn(
              '-mb-px rounded-t-sm border-b-2 pb-2.5 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
              isActive ? 'border-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
            )
          }
        >
          {label} {count !== undefined && <span className="ml-1 text-muted-foreground tabular-nums">{count.toLocaleString()}</span>}
        </NavLink>
      ))}
    </nav>
  )
}

export function SearchBox({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="relative min-w-56 flex-1">
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        aria-label="Search questions"
        placeholder="Search by text, ID, topic or source"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="pl-9"
      />
    </div>
  )
}
