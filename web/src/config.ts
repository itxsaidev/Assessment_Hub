declare const __APP_VERSION__: string // set in vite.config.ts

export const APP_NAME = 'Assessment Hub'
export const APP_VERSION = __APP_VERSION__

/** Public identifiers read from .env.local. No secrets belong here: everything below ships to the browser. */
export const config = {
  tenantId: (import.meta.env.VITE_ENTRA_TENANT_ID ?? '').trim(),
  clientId: (import.meta.env.VITE_ENTRA_CLIENT_ID ?? '').trim(),
  siteUrl: (import.meta.env.VITE_SHAREPOINT_SITE_URL ?? '').trim().replace(/\/+$/, ''),
}

const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/** Names of settings that are missing or malformed. The app shows a setup screen until this is empty. */
export const configProblems: string[] = [
  ...(GUID.test(config.tenantId) ? [] : ['VITE_ENTRA_TENANT_ID']),
  ...(GUID.test(config.clientId) ? [] : ['VITE_ENTRA_CLIENT_ID']),
  ...(/^https:\/\/[^/]+\.sharepoint\.com(\/.*)?$/i.test(config.siteUrl) ? [] : ['VITE_SHAREPOINT_SITE_URL']),
]
