import { createStandardPublicClientApplication, InteractionRequiredAuthError } from '@azure/msal-browser'
import type { AccountInfo, IPublicClientApplication } from '@azure/msal-browser'
import { config } from '@/config'
import { AuthRequiredError } from './types'
import type { SignedInUser } from './types'

/**
 * Microsoft sign-in for the browser: authorization code flow with PKCE, no client secret.
 * The permission is delegated, so the app can only do what the signed-in user can already do in SharePoint.
 */
const SCOPES = ['https://graph.microsoft.com/Sites.ReadWrite.All']

let msal: IPublicClientApplication | undefined

function toUser(account: AccountInfo): SignedInUser {
  return { id: account.localAccountId, name: account.name ?? account.username, email: account.username }
}

/** Finishes any sign-in in progress and returns the current user, if there is one. */
export async function initialize(): Promise<SignedInUser | null> {
  msal = await createStandardPublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: `https://login.microsoftonline.com/${config.tenantId}`,
      redirectUri: `${window.location.origin}/auth.html`,
      postLogoutRedirectUri: window.location.origin,
    },
    cache: { cacheLocation: 'sessionStorage' },
  })
  const result = await msal.handleRedirectPromise()
  const account = result?.account ?? msal.getActiveAccount() ?? msal.getAllAccounts()[0]
  if (!account) return null
  msal.setActiveAccount(account)
  return toUser(account)
}

export async function signIn(): Promise<void> {
  await msal?.loginRedirect({ scopes: SCOPES, loginHint: msal.getActiveAccount()?.username })
}

export async function signOut(): Promise<void> {
  await msal?.logoutRedirect({ account: msal.getActiveAccount() })
}

export async function getAccessToken(forceRefresh = false): Promise<string> {
  const account = msal?.getActiveAccount()
  if (!msal || !account) throw new AuthRequiredError()
  try {
    return (await msal.acquireTokenSilent({ scopes: SCOPES, account, forceRefresh })).accessToken
  } catch (error) {
    // Never redirect from here: that would discard whatever the user is typing. The UI offers sign-in instead.
    const code = (error as { errorCode?: string }).errorCode
    if (error instanceof InteractionRequiredAuthError || code === 'timed_out') throw new AuthRequiredError()
    throw error
  }
}
