import { StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'framer-motion'
import { ThemeProvider } from 'next-themes'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { AuthProvider } from './auth/auth-context'
import { Toaster } from './components/ui/sonner'
import { configProblems } from './config'
import { SetupPage } from './features/welcome'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    // graph-client already retries what is safe to repeat
    queries: { retry: false, staleTime: 60_000 },
    mutations: { retry: false },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {/* next-themes adds an inline script meant for server rendering. Here it can't run, so mark it as inert data. */}
    <ThemeProvider attribute="class" defaultTheme="system" disableTransitionOnChange scriptProps={{ type: 'application/json' }}>
      <MotionConfig reducedMotion="user">
        {configProblems.length > 0 ? (
          <SetupPage />
        ) : (
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <BrowserRouter>
                <App />
              </BrowserRouter>
            </AuthProvider>
          </QueryClientProvider>
        )}
        <Toaster position="bottom-right" />
      </MotionConfig>
    </ThemeProvider>
  </StrictMode>,
)
