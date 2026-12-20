export interface SignedInUser {
  /** Entra object ID */
  id: string
  name: string
  email: string
}

/** The session can no longer be renewed silently; the user has to sign in again. */
export class AuthRequiredError extends Error {
  constructor() {
    super('Your session has expired. Sign in again to continue.')
    this.name = 'AuthRequiredError'
  }
}
