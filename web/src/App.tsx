import { lazy, Suspense } from 'react'
import { Link, Route, Routes } from 'react-router'
import { useAuth } from './auth/auth-context'
import { ErrorBoundary } from './components/error-boundary'
import { AppShell } from './components/layout/app-shell'
import { SplashScreen } from './components/logo'
import { usePageTitle } from './components/page-header'
import { EmptyState } from './components/states'
import { Button } from './components/ui/button'
import { ExamGuard } from './features/mock-exam/exam-guard'
import { SignInPage } from './features/welcome'

const DashboardPage = lazy(() => import('./features/dashboard/dashboard-page'))
const QuickPracticePage = lazy(() => import('./features/quick-practice/quick-practice-page'))
const ExamPage = lazy(() => import('./features/mock-exam/exam-page'))
const ExamSessionPage = lazy(() => import('./features/mock-exam/exam-session-page'))
const HistoryPage = lazy(() => import('./features/history/history-page'))
const AttemptPage = lazy(() => import('./features/history/attempt-page'))
const QuestionBankPage = lazy(() => import('./features/question-bank/question-bank-page'))
const PreparationPage = lazy(() => import('./features/question-bank/preparation-page'))
const ProfilePage = lazy(() => import('./features/profile/profile-page'))

export function App() {
  const auth = useAuth()
  if (auth.status === 'loading') return <SplashScreen />
  if (auth.status === 'signed-out') return <SignInPage error={auth.error} />

  return (
    <ErrorBoundary>
      <Routes>
        <Route
          path="exam/session"
          element={
            <Suspense fallback={<div className="min-h-dvh bg-background" aria-busy="true" aria-label="Loading" />}>
              <ExamSessionPage />
            </Suspense>
          }
        />
        <Route
          element={
            <ExamGuard>
              <AppShell />
            </ExamGuard>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="practice" element={<QuickPracticePage />} />
          <Route path="exam" element={<ExamPage />} />
          <Route path="history" element={<HistoryPage />} />
          <Route path="history/:id" element={<AttemptPage />} />
          <Route path="questions" element={<QuestionBankPage />} />
          <Route path="questions/to-complete" element={<PreparationPage />} />
          <Route path="profile" element={<ProfilePage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </ErrorBoundary>
  )
}

function NotFound() {
  usePageTitle('Page not found')
  return (
    <EmptyState art="problem" heading="h1" title="This page doesn’t exist" action={<Button asChild><Link to="/">Go to the dashboard</Link></Button>}>
      The link may be out of date.
    </EmptyState>
  )
}
