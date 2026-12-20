import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const DOMAINS = ['Business Value', 'Platform Components', 'Power Apps', 'Power Automate', 'Copilot Studio']

function seed(graph: FakeGraph) {
  const scores = [52, 58, 55, 67, 64, 72, 78, 81]
  scores.forEach((score, index) => {
    graph.add('PL900_AssessmentAttempts', {
      AssessmentID: `a${index}`,
      AssessmentName: index % 3 === 2 ? 'Full mock exam' : 'Quick practice',
      AssessmentMode: index % 3 === 2 ? 'Full Mock Exam' : 'Quick Practice',
      Status: 'Completed',
      Score: score,
      TotalQuestions: 20,
      CorrectAnswers: Math.round(score / 5),
      TimeTaken: 900 + index * 60,
      TargetScore: 75,
      StartedAt: `2026-12-${String(index * 2 + 1).padStart(2, '0')}T09:00:00Z`,
    })
  })
  // None of these belong in this user's results.
  graph.add('PL900_AssessmentAttempts', { AssessmentID: 'other', AssessmentName: 'Someone else', Status: 'Completed', Score: 1, StartedAt: '2026-12-19T09:00:00Z' }, 'user-2')
  graph.add('PL900_AssessmentAttempts', { AssessmentID: 'open', AssessmentName: 'Unfinished', Status: 'In Progress', Score: 0, StartedAt: '2026-12-19T09:00:00Z' })
  DOMAINS.forEach((domain, index) => {
    for (let number = 0; number < 10; number++) {
      graph.add('PL900_AssessmentAnswers', { ResponseID: `${domain}${number}`, AssessmentID: 'a7', Domain: domain, IsCorrect: number < 9 - index })
    }
    for (let number = 0; number < 12 - index * 2; number++) graph.add('PL900_QuestionBank', question(index * 100 + number, { Domain: domain }))
  })
}

async function noSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
}

test('summarises only the signed-in user’s completed attempts', async ({ page }) => {
  seed(await new FakeGraph().attach(page))
  await page.goto('/')
  const figure = (label: string) => page.locator('dl > div', { hasText: label }).locator('dd')
  await expect(figure('Average score')).toHaveText('66%')
  await expect(figure('Best score')).toHaveText('81%')
  await expect(figure('Assessments completed')).toHaveText('8')
  await expect(page.getByText('Someone else')).toHaveCount(0)
  await expect(page.getByText('Unfinished')).toHaveCount(0)
  const accuracy = page.locator('[data-slot=card]', { hasText: 'Accuracy by domain' }).getByRole('listitem')
  await expect(accuracy).toHaveText(['Copilot Studio50%', 'Power Automate60%', 'Power Apps70%', 'Platform Components80%', 'Business Value90%'])
  await expect(page.getByText('40 active questions across the five domains')).toBeVisible()
})

test('guides a new user, and opens the question bank', async ({ page }) => {
  await new FakeGraph().attach(page)
  await page.goto('/')
  await expect(page).toHaveTitle('Assessment Hub')
  await expect(page.getByRole('complementary').getByText('Assessment Hub', { exact: true })).toBeVisible()
  await expect(page.getByText('Your progress starts with your first assessment')).toBeVisible()
  await page.getByRole('link', { name: 'Open the question bank' }).click()
  await expect(page.getByText('Add your first question')).toBeVisible()
})

for (const [name, width, scheme] of [['desktop-light', 1280, 'light'], ['desktop-dark', 1280, 'dark'], ['phone-light', 390, 'light']] as const) {
  test(`looks right on ${name}`, async ({ page }) => {
    const shots = process.env.SCREENSHOT_DIR
    await page.setViewportSize({ width, height: 860 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    const graph = await new FakeGraph().attach(page)
    seed(graph)
    graph.lists.PL900_QuestionBank[1].fields = question(1, { Question: 'Which two statements describe benefits of Dataverse for a company that keeps its customer records in several spreadsheets?', QuestionType: 'Multiple Select', CorrectAnswer: 'A;C', IsBookmarked: true, ReviewRequired: true, IsActive: false, Domain: 'Platform Components', Difficulty: 'Hard', Topic: 'Dataverse' })

    const capture = async (view: string, fullPage: boolean) => {
      await noSidewaysScroll(page)
      if (shots) await page.screenshot({ path: `${shots}/${view}-${name}.png`, fullPage })
    }
    await page.goto('/')
    await expect(page.getByText('Recent assessments')).toBeVisible()
    await expect(page.locator('.recharts-line-curve')).toBeVisible()
    await expect(page.getByText('Copilot Studio').first()).toBeVisible()
    // The newest attempt is on the 15th, however many labels fit.
    await expect(page.locator('.recharts-xAxis-tick-labels text').last()).toHaveText(/15/)
    await capture('dashboard', true)
    await page.goto('/questions')
    await expect(page.getByRole('row').nth(3)).toBeVisible()
    await capture('questions', false)
    await page.getByRole('button', { name: /benefits of Dataverse/ }).click()
    await expect(page.getByLabel('Option A is correct')).toBeChecked()
    await page.waitForTimeout(300) // let the panel finish sliding in
    await capture('editor', false)
    expect(errors).toEqual([])
  })
}
