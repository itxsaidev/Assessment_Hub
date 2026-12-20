import { expect, test } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

// The prepared questions come from e2e/import.
const LIST = 'PL900_QuestionBank'
let graph: FakeGraph

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
})

test('completes a prepared question without touching what the source recorded', async ({ page }) => {
  graph.add(LIST, question(9))
  await page.goto('/questions')
  await page.getByRole('link', { name: 'To complete 4' }).click()
  await expect(page.getByText('Prepared question 4')).toBeVisible()
  await page.getByRole('button', { name: 'Complete Q0051' }).click()
  const editor = page.getByRole('dialog')
  const add = editor.getByRole('button', { name: 'Add to question bank' })

  for (const label of ['Question', 'Option A', 'Option B', 'Explanation']) {
    await expect(editor.getByLabel(label, { exact: true })).toHaveAttribute('readonly', '')
  }
  await expect(editor.getByLabel('Option B is correct')).toBeChecked()
  await expect(editor.getByLabel('Option C is correct')).toBeDisabled()

  await add.click()
  await expect(editor.getByText('Enter the original option C.')).toBeVisible()
  await editor.getByLabel('Option C', { exact: true }).fill('beta')
  await add.click()
  await expect(editor.getByText('This repeats option B.')).toBeVisible()
  await editor.getByLabel('Option C', { exact: true }).fill('Gamma')
  await editor.getByLabel('Option D', { exact: true }).fill('Delta')
  await editor.getByLabel('Option E', { exact: true }).fill('Epsilon')
  await add.click()
  await expect(editor.getByText('Confirm this once every original option is filled in.')).toBeVisible()
  expect(graph.writes).toHaveLength(0)

  await editor.getByLabel('These are all the original options').check()
  await add.click()
  await expect(page.getByText('Q0051 added to the question bank')).toBeVisible()
  expect(graph.writes).toHaveLength(1)
  expect(graph.writes[0].method).toBe('POST')
  expect(graph.writes[0].body).toEqual({
    fields: {
      Title: 'Q0051',
      QuestionID: 'Q0051',
      Question: 'Prepared question 1',
      OptionA: 'Alpha',
      OptionB: 'Beta',
      OptionC: 'Gamma',
      OptionD: 'Delta',
      OptionE: 'Epsilon',
      CorrectAnswer: 'B',
      Explanation: 'Because.',
      Domain: 'Power Apps',
      Topic: 'Canvas apps',
      QuestionType: 'Single Select',
      Source: 'Practice, question 1 of 5.',
      IsBookmarked: false,
      IsActive: true,
      ReviewRequired: false,
    },
  })
  await expect(page.getByRole('link', { name: 'To complete 3' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Complete Q0051' })).toHaveCount(0)
  await page.getByRole('link', { name: 'In SharePoint 2' }).click()
  await expect(page.getByText('2 questions, 2 active')).toBeVisible()
})

test('keeps a question with a doubtful answer out of assessments', async ({ page }) => {
  await page.goto('/questions/to-complete')
  await page.getByRole('button', { name: 'Check the answer 1' }).click()
  await expect(page.getByRole('button', { name: /^Complete Q/ })).toHaveCount(1)
  await page.getByRole('button', { name: 'Complete Q0053' }).click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByText('It will be added as inactive and needing review.')).toBeVisible()
  await editor.getByLabel('Option B', { exact: true }).fill('Beta')
  await editor.getByLabel('These are all the original options').check()
  await editor.getByRole('button', { name: 'Add to question bank' }).click()
  await expect(editor).toBeHidden()
  expect(graph.lists[LIST][0].fields).toMatchObject({ QuestionID: 'Q0053', IsActive: false, ReviewRequired: true })
})

test('leaves out questions already in SharePoint', async ({ page }) => {
  graph.add(LIST, question(51))
  graph.add(LIST, question(54))
  await page.goto('/questions/to-complete')
  await expect(page.getByRole('button', { name: /^Complete Q/ })).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'All 2' })).toBeVisible()
})

test('counts come from SharePoint, and unverified questions are flagged', async ({ page }) => {
  graph.add(LIST, question(1))
  graph.add(LIST, question(2, { Question: 'Off', IsActive: false }))
  graph.add(LIST, question(3, { Question: 'Doubtful', ReviewRequired: true }))
  graph.add(LIST, question(4, { Question: 'Broken', OptionB: null }))
  await page.goto('/questions')
  await expect(page.getByText('4 questions, 3 active, 1 ready for assessments')).toBeVisible()
  const status = page.getByRole('group', { name: 'Status' })
  await expect(status.getByRole('button')).toHaveText(['All 4', 'Active 3', 'Inactive 1', 'Needs review 2', 'Bookmarked 0'])
  await status.getByRole('button', { name: 'Needs review' }).click()
  await expect(page.getByRole('row')).toHaveCount(3)
  await expect(page.getByRole('row', { name: /Doubtful/ })).toContainText('Needs review')
  await expect(page.getByRole('row', { name: /Broken/ })).toContainText('Incomplete')
  await status.getByRole('button', { name: 'Inactive' }).click()
  await expect(page.getByRole('row')).toHaveCount(2)
  await expect(page.getByRole('button', { name: 'Off', exact: true })).toBeVisible()
})
