import { expect, test } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const BANK = 'PL900_QuestionBank'
const ATTEMPTS = 'PL900_AssessmentAttempts'
const ANSWERS = 'PL900_AssessmentAnswers'

let graph: FakeGraph

const attempt = (id: string, changes: Record<string, unknown> = {}) => ({
  AssessmentID: id,
  AssessmentName: 'Quick practice',
  AssessmentMode: 'Quick Practice',
  Status: 'Completed',
  Score: 33.33,
  TotalQuestions: 3,
  CorrectAnswers: 1,
  IncorrectAnswers: 1,
  Unanswered: 1,
  TimeTaken: 150,
  QuestionIDs: '["Q0001","Q0002","Q0003"]',
  StartedAt: '2026-12-10T09:00:00Z',
  CompletedAt: '2026-12-10T09:03:00Z',
  ...changes,
})
const answer = (id: string, number: number, SelectedAnswer: string) => ({
  ResponseID: `${id}-Q000${number}`,
  AssessmentID: id,
  QuestionID: `Q000${number}`,
  QuestionTextSnapshot: `Question ${number} as it was`,
  SelectedAnswer,
  CorrectAnswer: 'A',
  IsCorrect: SelectedAnswer === 'A',
  IsMarkedForReview: number === 2,
  Domain: number === 1 ? 'Power Apps' : 'Power Automate',
  Topic: 'Canvas apps',
  ExplanationSnapshot: `Explanation ${number} as it was`,
  AttemptedAt: '2026-12-10T09:01:00Z',
})

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
  for (const number of [1, 2, 3]) graph.add(BANK, question(number, { Question: `Question ${number} as it is now` }))
  graph.add(ATTEMPTS, attempt('mine'))
  graph.add(ATTEMPTS, attempt('exam', { AssessmentName: 'Mock exam (60 minutes)', AssessmentMode: 'Full Mock Exam', Score: 70, StartedAt: '2026-12-12T09:00:00Z' }))
  graph.add(ATTEMPTS, attempt('open', { AssessmentName: 'Unfinished', Status: 'In Progress', StartedAt: '2026-12-01T09:00:00Z' }))
  graph.add(ATTEMPTS, attempt('theirs', { AssessmentName: 'Someone else' }), 'user-2')
  for (const id of ['mine', 'theirs']) {
    graph.add(ANSWERS, answer(id, 1, 'A'), id === 'mine' ? 'user-1' : 'user-2')
    graph.add(ANSWERS, answer(id, 2, 'B'), id === 'mine' ? 'user-1' : 'user-2')
  }
})

test('lists the user’s own assessments, newest first, and filters them by type', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page).toHaveTitle('History | Assessment Hub')
  const rows = page.locator('tbody tr')
  await expect(rows).toHaveCount(3)
  await expect(rows.nth(0)).toContainText('Mock exam (60 minutes)')
  await expect(rows.nth(1)).toContainText(/Quick practice.*Dec.*1 of 3.*50%.*3m.*Completed.*33%/)
  await expect(rows.nth(2)).toContainText('In Progress')
  await expect(rows.nth(2).getByRole('link')).toHaveCount(0) // nothing to review yet
  await expect(page.getByText('Someone else')).toHaveCount(0)
  await page.getByRole('button', { name: /^Full Mock Exam/ }).click()
  await expect(rows).toHaveCount(1)
})

test('opens a completed assessment as it was, and practises its incorrect answers', async ({ page }) => {
  await page.goto('/history')
  await page.locator('tbody').getByRole('link', { name: 'Quick practice' }).click()
  await expect(page).toHaveURL(/\/history\/mine$/)
  await expect(page.getByText('1 of 3 questions correct')).toBeVisible()
  await expect(page.getByText('Saved to your results')).toHaveCount(0)
  await expect(page.locator('details')).toHaveCount(3)
  const second = page.locator('details', { hasText: 'Question 2 as it was' })
  await expect(second.getByText('Marked for review')).toBeVisible()
  await second.locator('summary').click()
  await expect(second.getByText('Your answer')).toBeVisible()
  await expect(second.getByText('Explanation 2 as it was')).toBeVisible()
  await page.getByRole('button', { name: 'Practise 1 incorrect' }).click()
  await expect(page).toHaveURL(/\/practice$/)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText('Question 2 as it is now')
  expect(graph.writes).toHaveLength(0)
})

test('never shows someone else’s assessment, even with its link', async ({ page }) => {
  await page.goto('/history/theirs')
  await expect(page.getByText('This assessment isn’t in your history')).toBeVisible()
  await expect(page.getByText('as it was')).toHaveCount(0)
  await page.getByRole('link', { name: 'See your history' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(3)
})

test('explains an empty history, and recovers from a loading error', async ({ page }) => {
  graph.lists[ATTEMPTS].length = 0
  graph.fail = { method: 'GET', status: 403, list: ATTEMPTS }
  await page.goto('/history')
  await expect(page.getByText('Your history didn’t load')).toBeVisible()
  graph.fail = null
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('No assessments yet')).toBeVisible()
})

test('pages through a long history', async ({ page }) => {
  for (let number = 0; number < 30; number++) graph.add(ATTEMPTS, attempt(`more-${number}`))
  await page.goto('/history')
  await expect(page.getByText('1 to 25 of 33')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.locator('tbody tr')).toHaveCount(8)
})
