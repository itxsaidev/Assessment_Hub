import { expect, test } from '@playwright/test'

test('starts Microsoft sign-in with PKCE, the right scope and no secret', async ({ page }) => {
  // Catch the redirect here, so nothing reaches Microsoft.
  let target: URL | undefined
  await page.route('https://login.microsoftonline.com/**', async (route) => {
    const url = new URL(route.request().url())
    if (url.pathname.endsWith('/authorize')) target = url
    await route.fulfill({ contentType: 'text/html', body: 'Microsoft sign-in' })
  })
  await page.goto('/questions')
  await expect(page).toHaveTitle('Assessment Hub')
  await expect(page.getByText('Assessment Hub', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Sign in with Microsoft' }).click()
  await expect(page.getByText('Microsoft sign-in', { exact: true })).toBeVisible()

  const params = target!.searchParams
  expect(target!.pathname).toContain('/00000000-0000-0000-0000-000000000001/')
  expect(params.get('response_type')).toBe('code')
  expect(params.get('code_challenge_method')).toBe('S256')
  expect(params.get('redirect_uri')).toBe('http://localhost:5175/auth.html')
  expect(params.get('scope')).toContain('https://graph.microsoft.com/Sites.ReadWrite.All')
  expect(target!.href).not.toContain('secret')
})
