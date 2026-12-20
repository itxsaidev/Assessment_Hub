import { getAccessToken } from '@/auth/auth-client'
import { AuthRequiredError } from '@/auth/types'

const GRAPH = 'https://graph.microsoft.com/v1.0'
const MAX_TRIES = 4

export class GraphError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'GraphError'
    this.status = status
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  body?: unknown
  /** Reject the write if the item has changed since this ETag was read. */
  ifMatch?: string
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function describe(status: number, detail: string): string {
  if (status === 403) return 'You don’t have permission to do this in SharePoint. Ask the site owner for edit access.'
  if (status === 404) return 'SharePoint couldn’t find this. It may have been deleted or moved.'
  if (status === 412) return 'Someone else changed this item after you opened it. Close it and open it again to see the latest version.'
  if (status === 429 || status === 503) return 'SharePoint is busy right now. Wait a minute, then try again.'
  if (/unique/i.test(detail)) return 'That ID is already in use. Choose a different one.'
  return detail || `SharePoint returned an unexpected error (HTTP ${status}).`
}

/** Calls Microsoft Graph as the signed-in user, retrying only when repeating the request is safe. */
export async function graphRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, ifMatch } = options
  const url = path.startsWith('https://') ? path : GRAPH + path
  if (!url.startsWith(`${GRAPH}/`)) throw new Error('Refusing to send an access token outside Microsoft Graph')

  let refreshed = false
  for (let attempt = 1; ; attempt++) {
    const token = await getAccessToken(refreshed)
    const canRetry = attempt < MAX_TRIES
    let response: Response
    try {
      response = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body !== undefined && { 'Content-Type': 'application/json' }),
          ...(ifMatch && { 'If-Match': ifMatch }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch {
      // A write may have reached SharePoint before the connection dropped, so only reads are repeated.
      if (method === 'GET' && canRetry) {
        await wait(500 * 2 ** attempt)
        continue
      }
      throw new GraphError(0, 'Can’t reach SharePoint. Check your connection, then try again.')
    }

    if (response.ok) return (response.status === 204 ? undefined : await response.json()) as T

    if (response.status === 401) {
      if (refreshed) throw new AuthRequiredError()
      refreshed = true
      continue
    }
    // 429 and 503 mean the request was turned away unprocessed; 504 leaves that open.
    const turnedAway = response.status === 429 || response.status === 503
    if (canRetry && (turnedAway || (response.status === 504 && method === 'GET'))) {
      const retryAfter = Number(response.headers.get('Retry-After'))
      await wait(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt)
      continue
    }

    const payload = (await response.json().catch(() => null)) as { error?: { message?: string } } | null
    throw new GraphError(response.status, describe(response.status, payload?.error?.message ?? ''))
  }
}
