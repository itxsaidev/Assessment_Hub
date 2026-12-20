import { defineConfig } from '@playwright/test'

// Placeholder identifiers: these tests never contact Microsoft.
const env = {
  VITE_ENTRA_TENANT_ID: '00000000-0000-0000-0000-000000000001',
  VITE_ENTRA_CLIENT_ID: '00000000-0000-0000-0000-000000000002',
  VITE_SHAREPOINT_SITE_URL: 'https://contoso.sharepoint.com/sites/Task',
}

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
  use: { channel: 'msedge', trace: 'retain-on-failure' }, // uses the Edge that ships with Windows
  projects: [
    { name: 'app', testIgnore: 'sign-in.spec.ts', use: { baseURL: 'http://localhost:5174' } },
    { name: 'sign-in', testMatch: 'sign-in.spec.ts', use: { baseURL: 'http://localhost:5175' } },
  ],
  webServer: [
    // e2e mode swaps Microsoft sign-in for a fixed test user
    { command: 'npx vite --mode e2e --port 5174', url: 'http://localhost:5174', env, reuseExistingServer: false },
    // the real sign-in code
    { command: 'npx vite --port 5175', url: 'http://localhost:5175', env, reuseExistingServer: false },
  ],
})
