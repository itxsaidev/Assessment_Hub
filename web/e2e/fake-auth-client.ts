import type { SignedInUser } from '../src/auth/types.ts'

/** Stands in for src/auth/auth-client.ts in `--mode e2e` only. */
export const initialize = async (): Promise<SignedInUser> => ({ id: 'user-1', name: 'Asha Verma', email: 'asha@contoso.com' })
export const signIn = async () => {}
export const signOut = async () => {}
export const getAccessToken = async () => 'test-token'
