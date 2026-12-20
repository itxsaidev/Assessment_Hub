import { createContext, use, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { initialize } from '@/auth/auth-client'
import type { SignedInUser } from './types'

type AuthState =
  | { status: 'loading' }
  | { status: 'signed-out'; error?: string }
  | { status: 'signed-in'; user: SignedInUser }

const AuthContext = createContext<AuthState>({ status: 'loading' })

// Started once per page load: the sign-in response can only be redeemed once, and StrictMode runs effects twice.
let started: Promise<SignedInUser | null> | undefined

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' })

  useEffect(() => {
    let current = true
    started ??= initialize()
    started.then(
      (user) => current && setState(user ? { status: 'signed-in', user } : { status: 'signed-out' }),
      (error: Error) => current && setState({ status: 'signed-out', error: error.message }),
    )
    return () => {
      current = false
    }
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}

export const useAuth = () => use(AuthContext)

export function useUser(): SignedInUser {
  const auth = use(AuthContext)
  if (auth.status !== 'signed-in') throw new Error('useUser needs a signed-in user')
  return auth.user
}
