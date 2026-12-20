import { toast } from 'sonner'
import { signIn } from '@/auth/auth-client'
import { AuthRequiredError } from '@/auth/types'

/** Shows why a save failed, with a sign-in button when that is the fix. */
export function notifyError(title: string, error: Error) {
  toast.error(title, {
    description: error.message,
    duration: 10_000,
    action: error instanceof AuthRequiredError ? { label: 'Sign in', onClick: () => void signIn() } : undefined,
  })
}
