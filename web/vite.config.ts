import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { preparedQuestions } from './build/prepared-questions.ts'
import app from './package.json' with { type: 'json' }

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url))

export default defineConfig(({ mode, command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    preparedQuestions(command === 'build' ? undefined : path(mode === 'e2e' ? './e2e/import' : '../import')),
  ],
  define: { __APP_VERSION__: JSON.stringify(app.version) },
  // Test and development servers can run side by side; sharing one cache would load React twice.
  cacheDir: mode === 'e2e' ? 'node_modules/.vite-e2e' : 'node_modules/.vite',
  resolve: {
    alias: [
      // Browser tests replace Microsoft sign-in with a fixed test user. Only `--mode e2e` does this,
      // so the stand-in is never part of a normal build.
      ...(mode === 'e2e'
        ? [{ find: '@/auth/auth-client', replacement: path('./e2e/fake-auth-client.ts') }]
        : []),
      { find: '@', replacement: path('./src') },
    ],
  },
  build: {
    // auth.html is the sign-in redirect page
    rolldownOptions: {
      input: [path('./index.html'), path('./auth.html')],
      output: {
        // Libraries change less often than the app, so returning visitors keep them in their cache.
        codeSplitting: {
          groups: [
            { name: 'msal', test: /node_modules[\\/]@azure/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'motion', test: /node_modules[\\/](framer-motion|motion-dom|motion-utils)[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true, // the port is part of the redirect URI registered in Entra
    fs: { allow: ['.'] }, // keeps the parent folder, and its .env with the client secret, out of reach
  },
  test: { include: ['src/**/*.test.ts'] },
}))
