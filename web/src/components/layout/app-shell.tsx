import { Suspense, useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ChevronsUpDownIcon,
  ClipboardCheckIcon,
  HistoryIcon,
  LayoutDashboardIcon,
  LibraryBigIcon,
  LogOutIcon,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
  TargetIcon,
  UserRoundIcon,
} from 'lucide-react'
import { useTheme } from 'next-themes'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { signOut } from '@/auth/auth-client'
import { useUser } from '@/auth/auth-context'
import { Avatar } from '@/components/avatar'
import { ErrorBoundary } from '@/components/error-boundary'
import { Logo } from '@/components/logo'
import { PageSkeleton } from '@/components/states'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { certification } from '@/domain/certification'
import { cn } from '@/lib/utils'

// Add an entry here when a module ships.
const NAVIGATION = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboardIcon },
  { to: '/practice', label: 'Quick practice', icon: TargetIcon },
  { to: '/exam', label: 'Mock exam', icon: ClipboardCheckIcon },
  { to: '/history', label: 'History', icon: HistoryIcon },
  { to: '/questions', label: 'Question bank', icon: LibraryBigIcon },
]

function Navigation({ place, onNavigate }: { place: string; onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      <div className="rounded-xl bg-white/6 px-3 py-2.5 ring-1 ring-white/8">
        <p className="text-sm font-semibold">{certification.code}</p>
        <p className="text-xs text-sidebar-foreground/75">{certification.subject}</p>
      </div>
      <nav aria-label="Main" className="flex flex-col gap-1">
        {NAVIGATION.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'group relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-sidebar-ring/60',
                isActive ? 'text-sidebar-accent-foreground' : 'text-sidebar-foreground/75 hover:bg-white/6 hover:text-sidebar-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.span
                    layoutId={`current-page-${place}`}
                    className="absolute inset-0 rounded-xl bg-sidebar-accent shadow-sm ring-1 ring-white/10"
                    transition={{ type: 'spring', bounce: 0.15, duration: 0.45 }}
                  />
                )}
                <Icon className="relative size-4.5 transition-transform duration-200 group-hover:scale-110" aria-hidden />
                <span className="relative">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

function UserMenu({ onNavigate }: { onNavigate?: () => void }) {
  const user = useUser()
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left outline-none transition-colors hover:bg-white/6 focus-visible:ring-3 focus-visible:ring-sidebar-ring/60 aria-expanded:bg-white/6">
        <Avatar name={user.name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{user.name}</span>
          <span className="block truncate text-xs text-sidebar-foreground/70">{user.email}</span>
        </span>
        <ChevronsUpDownIcon className="size-4 shrink-0 text-sidebar-foreground/70" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuItem
          onSelect={() => {
            onNavigate?.()
            void navigate('/profile')
          }}
        >
          <UserRoundIcon /> Profile and settings
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuLabel>Appearance</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="light">
            <SunIcon /> Light
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <MoonIcon /> Dark
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="system">
            <MonitorIcon /> Match device
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function AppShell() {
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    window.scrollTo({ top: 0 }) // newer browsers return a promise from this, which an effect must not
  }, [pathname])

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_1fr]">
      <a
        href="#content"
        className="sr-only z-50 rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:px-4 focus:py-2"
      >
        Skip to content
      </a>
      <aside className="bg-brand-dark sticky top-0 hidden h-dvh flex-col justify-between overflow-y-auto p-4 text-sidebar-foreground lg:flex">
        <div className="space-y-6">
          <Logo className="px-2 pt-2" />
          <Navigation place="sidebar" />
        </div>
        <UserMenu />
      </aside>

      <header className="bg-brand-dark sticky top-0 z-20 flex h-15 items-center justify-between px-4 text-sidebar-foreground shadow-md lg:hidden">
        <Logo />
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon-lg" aria-label="Open menu" className="hover:bg-white/10 hover:text-sidebar-foreground aria-expanded:bg-white/10 aria-expanded:text-sidebar-foreground">
              <MenuIcon className="size-5" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" aria-describedby={undefined} className="bg-brand-dark justify-between border-0 p-4 text-sidebar-foreground">
            <div className="space-y-6">
              <SheetTitle className="px-2 pt-1 text-sidebar-foreground">Menu</SheetTitle>
              <Navigation place="menu" onNavigate={closeMenu} />
            </div>
            <UserMenu onNavigate={closeMenu} />
          </SheetContent>
        </Sheet>
      </header>

      <main id="content" tabIndex={-1} className="min-w-0 px-4 py-6 outline-none sm:px-8 sm:py-10">
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="mx-auto max-w-6xl"
        >
          <ErrorBoundary>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </motion.div>
      </main>
    </div>
  )
}
