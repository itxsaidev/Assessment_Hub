import { expect, test } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const LIST = 'PL900_QuestionBank'
let graph: FakeGraph

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
})

test('adds the first question with the exact SharePoint columns', async ({ page }) => {
  await page.goto('/questions')
  await page.getByRole('button', { name: 'Add question' }).click()
  const editor = page.getByRole('dialog')

  await editor.getByRole('button', { name: 'Add question' }).click()
  await expect(editor.getByText('Enter the question.')).toBeVisible()
  await expect(editor.getByText('Mark the correct answer.')).toBeVisible()
  expect(graph.writes).toHaveLength(0)

  await editor.getByLabel('Question', { exact: true }).fill('  Which two are Power Platform products?  ')
  await editor.getByLabel('Type').click()
  await page.getByRole('option', { name: 'Multiple Select' }).click()
  for (const [letter, text] of [['A', 'Power Apps'], ['B', 'Azure DevOps'], ['C', 'Power Automate']]) {
    await editor.getByLabel(`Option ${letter}`, { exact: true }).fill(text)
  }
  await editor.getByLabel('Option C is correct').check()
  await editor.getByLabel('Option A is correct').check()
  await editor.getByLabel('Domain').click()
  await page.getByRole('option', { name: 'Platform Components' }).click()
  await editor.getByLabel('Topic').fill('Products')
  await editor.getByRole('button', { name: 'Add question' }).click()

  await expect(editor).toBeHidden()
  await expect(page.getByRole('button', { name: 'Which two are Power Platform products?' })).toBeVisible()
  expect(graph.writes).toHaveLength(1)
  expect(graph.writes[0].body).toEqual({
    fields: {
      // Q0051 to Q0054 are reserved for the questions in e2e/import
      Title: 'Q0055',
      QuestionID: 'Q0055',
      Question: 'Which two are Power Platform products?',
      OptionA: 'Power Apps',
      OptionB: 'Azure DevOps',
      OptionC: 'Power Automate',
      CorrectAnswer: 'A;C',
      Domain: 'Platform Components',
      Topic: 'Products',
      Difficulty: 'Medium',
      QuestionType: 'Multiple Select',
      IsBookmarked: false,
      IsActive: true,
      ReviewRequired: false,
    },
  })
})

test('true/false questions fill in their own options', async ({ page }) => {
  graph.add(LIST, question(1))
  await page.goto('/questions')
  await page.getByRole('button', { name: 'Add question' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Type').click()
  await page.getByRole('option', { name: 'True/False' }).click()
  await expect(editor.getByRole('radio')).toHaveCount(2)
  await editor.getByLabel('Option B is correct').check()
  await editor.getByLabel('Question', { exact: true }).fill('Dataverse is a spreadsheet.')
  await editor.getByLabel('Domain').click()
  await page.getByRole('option', { name: 'Platform Components' }).click()
  await editor.getByLabel('Topic').fill('Dataverse')
  await editor.getByRole('button', { name: 'Add question' }).click()
  await expect(editor).toBeHidden()
  expect(graph.lists[LIST][1].fields).toMatchObject({ QuestionID: 'Q0055', OptionA: 'True', OptionB: 'False', CorrectAnswer: 'B' })
})

test('edits a question, and refuses to overwrite someone else’s change', async ({ page }) => {
  graph.add(LIST, question(1, { Source: 'Practice book' }))
  await page.goto('/questions')
  await page.getByRole('button', { name: /Which Power Platform product/ }).click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('Question ID')).toBeDisabled()
  await editor.getByLabel('Topic').fill('App types')
  await editor.getByLabel('Source').fill('')
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await expect(editor).toBeHidden()
  expect(graph.lists[LIST][0].fields).toMatchObject({ Topic: 'App types', Source: null, CorrectAnswer: 'A' })

  await expect(page.getByText('App types')).toBeVisible()
  await page.getByRole('button', { name: /Which Power Platform product/ }).click()
  graph.lists[LIST][0].version++ // a colleague saves first
  await editor.getByLabel('Topic').fill('Mine')
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Someone else changed this item')).toBeVisible()
  await expect(editor.getByLabel('Topic')).toHaveValue('Mine')
  expect(graph.lists[LIST][0].fields.Topic).toBe('App types')
})

test('stores a fifth option, and refuses an ID reserved for a prepared question', async ({ page }) => {
  const five = { Question: 'Which two?', OptionE: 'Copilot Studio', QuestionType: 'Multiple Select', CorrectAnswer: 'A;E' }
  graph.add(LIST, question(1, five))
  await page.goto('/questions')
  await page.getByRole('button', { name: 'Which two?' }).click()
  const editor = page.getByRole('dialog')
  await expect(editor.getByLabel('Option E', { exact: true })).toHaveValue('Copilot Studio')
  await expect(editor.getByLabel('Option E is correct')).toBeChecked()
  await editor.getByLabel('Option E', { exact: true }).fill('Microsoft Copilot Studio')
  await editor.getByRole('button', { name: 'Save changes' }).click()
  await expect(editor).toBeHidden()
  expect(graph.lists[LIST][0].fields).toMatchObject({ OptionE: 'Microsoft Copilot Studio', CorrectAnswer: 'A;E' })
  await expect(page.getByText('1 question, 1 active')).toBeVisible()

  await page.getByRole('button', { name: 'Add question' }).click()
  await editor.getByLabel('Question ID').fill('q0052')
  await editor.getByLabel('Option E', { exact: true }).fill('Five')
  await editor.getByRole('button', { name: 'Add question' }).click()
  await expect(editor.getByText('Another question already uses this ID.')).toBeVisible()
  await expect(editor.getByText('Fill in option D before option E.')).toBeVisible()
  expect(graph.writes).toHaveLength(1)
})

test('asks before discarding unsaved changes', async ({ page }) => {
  graph.add(LIST, question(1))
  await page.goto('/questions')
  await page.getByRole('button', { name: /Which Power Platform product/ }).click()
  await page.getByRole('dialog').getByLabel('Topic').fill('Changed')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Keep editing' }).click()
  await expect(page.getByRole('dialog').getByLabel('Topic')).toHaveValue('Changed')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  expect(graph.writes).toHaveLength(0)
})

test('switches flags, and puts them back if SharePoint refuses', async ({ page }) => {
  graph.add(LIST, question(1))
  await page.goto('/questions')
  const active = page.getByRole('switch', { name: 'Use Q0001 in assessments' })
  await active.click()
  await expect(active).not.toBeChecked()
  await expect.poll(() => graph.lists[LIST][0].fields.IsActive).toBe(false)
  expect(graph.writes[0].body).toEqual({ IsActive: false })

  graph.fail = { method: 'PATCH', status: 403 }
  await page.getByRole('button', { name: 'Bookmark Q0001' }).click()
  await expect(page.getByText('You don’t have permission')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Bookmark Q0001' })).toHaveAttribute('aria-pressed', 'false')
})

test('deletes only after confirmation', async ({ page }) => {
  graph.add(LIST, question(1))
  graph.add(LIST, question(2, { Question: 'Second question' }))
  await page.goto('/questions')
  await page.getByRole('button', { name: 'More actions for Q0001' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  expect(graph.writes).toHaveLength(0)
  await page.getByRole('button', { name: 'More actions for Q0001' }).click()
  await page.getByRole('menuitem', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('Q0001 deleted')).toBeVisible()
  await expect(page.getByText('1 question, 1 active')).toBeVisible()
  expect(graph.lists[LIST].map((item) => item.fields.QuestionID)).toEqual(['Q0002'])
})

test('searches, filters and pages', async ({ page }) => {
  for (let number = 1; number <= 30; number++) graph.add(LIST, question(number))
  graph.add(LIST, question(31, { Question: 'What triggers a cloud flow?', Domain: 'Power Automate', Topic: 'Cloud flows' }))
  await page.goto('/questions')
  await expect(page.getByText('1 to 25 of 31')).toBeVisible()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByText('26 to 31 of 31')).toBeVisible()
  await page.getByLabel('Search questions').fill('flow triggers')
  await expect(page.getByRole('row')).toHaveCount(2)
  await page.reload()
  await expect(page.getByLabel('Search questions')).toHaveValue('flow triggers')
  await page.getByLabel('Domain').click()
  await page.getByRole('option', { name: 'Power Apps' }).click()
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page.getByText('1 to 25 of 31')).toBeVisible()
})

test('lists questions by ID, not by when they were created', async ({ page }) => {
  for (const number of [49, 32, 1]) graph.add(LIST, question(number))
  await page.goto('/questions')
  await expect(page.locator('tbody .tabular-nums')).toHaveText(['Q0001', 'Q0032', 'Q0049'])
})

test('explains a load failure and recovers', async ({ page }) => {
  graph.add(LIST, question(1))
  graph.fail = { method: 'GET', status: 403 }
  await page.goto('/questions')
  await expect(page.getByRole('alert')).toContainText('You don’t have permission')
  graph.fail = null
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('1 question, 1 active')).toBeVisible()
})
