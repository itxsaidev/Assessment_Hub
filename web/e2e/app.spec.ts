import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const BANK = 'PL900_QuestionBank'
const ATTEMPTS = 'PL900_AssessmentAttempts'
const ANSWERS = 'PL900_AssessmentAnswers'
const DOMAINS = ['Business Value', 'Platform Components', 'Power Apps', 'Power Automate', 'Copilot Studio']

let graph: FakeGraph

/** Five finished assessments of ten questions, two for each domain. Copilot Studio goes worst. */
function seed() {
  for (let number = 1; number <= 30; number++) {
    graph.add(BANK, question(number, { Question: `Question ${number}: which product should the team use to build this?`, Domain: DOMAINS[number % 5], Topic: `${DOMAINS[number % 5]} basics` }))
  }
  for (let index = 0; index < 5; index++) {
    const day = new Date(Date.now() - (9 - index * 2) * 86_400_000).toISOString()
    const id = `a${index}`
    const score = 50 + index * 10
    graph.add(ATTEMPTS, {
      AssessmentID: id, AssessmentName: 'Quick practice', AssessmentMode: 'Quick Practice', Status: 'Completed', Score: score, TotalQuestions: 10,
      CorrectAnswers: score / 10, IncorrectAnswers: 10 - score / 10, Unanswered: 0, TimeTaken: 400 + index * 60, StartedAt: day, CompletedAt: day,
      QuestionIDs: JSON.stringify(Array.from({ length: 10 }, (_, number) => `Q${String(number + 1).padStart(4, '0')}`)),
    })
    for (let number = 1; number <= 10; number++) {
      const domain = DOMAINS[number % 5]
      const correct = domain === 'Copilot Studio' ? index === 4 : domain === 'Business Value' || index > 1
      graph.add(ANSWERS, {
        ResponseID: `${id}-${number}`, AssessmentID: id, QuestionID: `Q${String(number).padStart(4, '0')}`, QuestionTextSnapshot: `Question ${number}: which product should the team use to build this?`,
        SelectedAnswer: correct ? 'A' : 'B', CorrectAnswer: 'A', IsCorrect: correct, Domain: domain, Topic: `${domain} basics`, ExplanationSnapshot: 'Power Apps is the low-code app builder.', AttemptedAt: day,
      })
    }
  }
}

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
})

const dashboardCard = (page: Page, title: string) => page.locator('[data-slot=card]', { hasText: title })

test('the dashboard shows figures, topics and activity that match SharePoint', async ({ page }) => {
  seed()
  graph.lists[BANK][0].fields.IsActive = false
  await page.goto('/')
  const figure = (label: string) => page.locator('dl > div', { hasText: label }).locator('dd')
  await expect(figure('Total questions')).toHaveText('30')
  await expect(figure('Active questions')).toHaveText('29')
  await expect(figure('Assessments completed')).toHaveText('5')
  await expect(figure('Average score')).toHaveText('70%')
  await expect(figure('Best score')).toHaveText('90%')
  await expect(figure('Practice time')).toHaveText('43m')
  await expect(page.getByText('You scored 90% in your latest assessment, 10 points higher than the one before. Copilot Studio needs the most work, at 20% correct.')).toBeVisible()
  const topics = dashboardCard(page, 'Your topics')
  await expect(topics.getByRole('listitem')).toHaveText(['Copilot Studio basics2 of 10 correct20%', 'Business Value basics10 of 10 correct100%'])
  await expect(dashboardCard(page, 'Recent activity')).toContainText('50 questions answered on 5 days in the last 14 days')

  await page.getByRole('link', { name: 'Practise Copilot Studio' }).click()
  await expect(page.getByRole('button', { name: /^Copilot Studio/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('6 questions ready to practise')).toBeVisible()
})

test('a practice about one domain asks only its questions, and records the domain', async ({ page }) => {
  seed()
  await page.goto('/practice')
  await page.getByRole('button', { name: /^Power Automate/ }).click()
  await page.getByText('5', { exact: true }).click()
  await page.getByRole('button', { name: 'Start practice' }).click()
  for (let number = 0; number < 5; number++) {
    await expect(page.getByText('Power Automate, Power Automate basics')).toBeVisible()
    await page.locator('fieldset label').first().click()
    await page.getByRole('button', { name: 'Check answer' }).click()
    await page.getByRole('button', { name: /^(Next question|See results)$/ }).click()
  }
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS].at(-1)?.fields).toMatchObject({ AssessmentName: 'Quick practice: Power Automate', AssessmentMode: 'Quick Practice', SelectedDomains: '["Power Automate"]', Score: 100 })
})

test('the profile shows the user and their results, and remembers settings', async ({ page }) => {
  seed()
  await page.goto('/')
  await page.getByRole('button', { name: /Asha Verma/ }).click()
  await page.getByRole('menuitem', { name: 'Profile and settings' }).click()
  await expect(page.getByRole('heading', { name: 'Asha Verma' })).toBeVisible()
  await expect(page.locator('dl > div', { hasText: 'Questions answered' }).locator('dd')).toHaveText('50')
  await page.getByText('Dark', { exact: true }).click()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await page.getByLabel('Usual practice length').click()
  await page.getByRole('option', { name: '20 questions' }).click()
  await page.getByRole('switch', { name: 'Open mock exams in full screen' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.getByRole('switch', { name: 'Open mock exams in full screen' })).not.toBeChecked()
  await page.goto('/practice')
  await expect(page.getByRole('radio', { name: '20 questions' })).toBeChecked()
  expect(graph.writes).toHaveLength(0)
})

test('the mock exam keeps questions marked for review, and saves the marks', async ({ page }) => {
  for (let number = 1; number <= 50; number++) graph.add(BANK, question(number))
  await page.goto('/exam')
  await page.getByRole('button', { name: 'Start exam' }).click()
  const mark = page.getByRole('button', { name: 'Mark for review' })
  await page.locator('fieldset label').first().click()
  await mark.click()
  await expect(mark).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(mark).toHaveAttribute('aria-pressed', 'false')
  await page.locator('fieldset label').first().click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Question 1, answered, marked for review' })).toBeVisible()
  await page.getByRole('button', { name: 'Submit exam' }).click()
  await expect(page.getByRole('alertdialog').locator('dd')).toHaveText(['50', '2', '48', '1'])
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit exam' }).click()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ANSWERS].map(({ fields }) => fields.IsMarkedForReview).sort()).toEqual([false, true])
})

test('the question bank filters by topic, previews a question and adds several in a row', async ({ page }) => {
  seed()
  await page.goto('/questions')
  await page.getByLabel('Topic').click()
  await expect(page.getByRole('option')).toHaveCount(6)
  await page.getByRole('option', { name: 'Power Apps basics' }).click()
  await expect(page.getByText('6 questions match your filters.')).toBeVisible()
  await page.getByLabel('Domain').click()
  await page.getByRole('option', { name: 'Power Automate' }).click()
  await page.getByLabel('Topic').click()
  await expect(page.getByRole('option')).toHaveText(['All topics', 'Power Automate basics'])
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Clear filters' }).click()
  await expect(page).toHaveURL(/\/questions$/)

  await page.getByRole('button', { name: 'Add question' }).click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Question', { exact: true }).fill('First new question')
  await editor.getByLabel('Option A', { exact: true }).fill('Yes')
  await editor.getByLabel('Option B', { exact: true }).fill('No')
  await editor.getByLabel('Option B is correct').check()
  await editor.getByLabel('Domain').click()
  await page.getByRole('option', { name: 'Power Apps' }).click()
  await editor.getByRole('button', { name: 'Preview' }).click()
  await expect(editor.getByRole('heading', { name: 'First new question' })).toBeVisible()
  await expect(editor.locator('label', { hasText: 'No' })).toContainText('Correct answer')
  await editor.getByRole('button', { name: 'Save and add another' }).click() // the topic is missing
  await expect(editor.getByText('Enter a topic.')).toBeVisible()
  await expect(editor.getByLabel('Topic')).toBeFocused()
  await editor.getByLabel('Topic').fill('New topic')
  await editor.getByRole('button', { name: 'Save and add another' }).click()
  await expect(editor.getByLabel('Question ID')).toHaveValue('Q0056')
  await expect(editor.getByLabel('Question', { exact: true })).toHaveValue('')
  await expect(editor.getByLabel('Question', { exact: true })).toBeFocused()
  await expect(editor.getByLabel('Topic')).toHaveValue('New topic')
  await page.keyboard.press('Escape') // nothing new entered, so nothing to confirm
  await expect(editor).toBeHidden()
  expect(graph.writes).toHaveLength(1)
  expect(graph.lists[BANK].at(-1)?.fields).toMatchObject({ QuestionID: 'Q0055', CorrectAnswer: 'B', Topic: 'New topic' })
})

test('a page that fails to load says so, and other pages still work', async ({ page }) => {
  await page.goto('/')
  await page.route('**/history-page.tsx*', (route) => route.abort())
  await page.getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('This page didn’t load')
  await page.getByRole('link', { name: 'Question bank', exact: true }).click()
  await expect(page.getByText('Add your first question')).toBeVisible()
  await page.goto('/nowhere')
  await expect(page.getByText('This page doesn’t exist')).toBeVisible()
})

test('the keyboard can skip the menu, and the phone menu closes after a choice', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText('Your progress starts with your first assessment')).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('#content')).toBeFocused()
  await page.setViewportSize({ width: 390, height: 800 })
  await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'History', exact: true }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await expect(page.getByText('No assessments yet')).toBeVisible()
})

for (const [name, width, height, scheme] of [
  ['desktop-light', 1440, 900, 'light'], ['desktop-dark', 1440, 900, 'dark'], ['laptop-light', 1100, 760, 'light'], ['tablet-light', 820, 1100, 'light'], ['phone-light', 390, 844, 'light'], ['phone-dark', 360, 780, 'dark'],
] as const) {
  test(`fits and looks right on ${name}`, async ({ page }) => {
    const shots = process.env.SCREENSHOT_DIR
    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    seed()
    for (const [view, path, ready] of [
      ['dashboard', '/', 'Recent assessments'], ['history', '/history', 'Every assessment'], ['attempt', '/history/a1', 'Review your answers'],
      ['profile', '/profile', 'Practice time'], ['practice-setup', '/practice', 'ready to practise'], ['exam', '/exam', 'needed before you can start'],
      ['questions', '/questions?domain=Power%20Apps', 'match your filters'],
    ]) {
      await page.goto(path)
      await expect(page.getByText(ready).first()).toBeVisible()
      if (view === 'dashboard') await expect(page.locator('.recharts-line-curve')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), view).toBe(0)
      if (shots) await page.screenshot({ path: `${shots}/v5-${view}-${name}.png`, fullPage: true })
    }
    expect(errors).toEqual([])
  })
}
