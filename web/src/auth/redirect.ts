import { broadcastResponseToMainFrame } from '@azure/msal-browser/redirect-bridge'

// Loaded only by auth.html, the redirect URI registered in Entra. Hands the sign-in response back to the app.
broadcastResponseToMainFrame().catch(() => window.location.replace('/'))
