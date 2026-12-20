import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const BANK = 'PL900_QuestionBank'
const ATTEMPTS = 'PL900_AssessmentAttempts'
const ANSWERS = 'PL900_AssessmentAnswers'
const SECRET = 'Only shown after answering.'
const REFERENCES = '\n\nMicrosoft Learn references:\n- Training | Microsoft Learn (https://learn.microsoft.com/training/x/)\n- Action Center'

const SINGLE = question(1, { Question: 'Single question', Explanation: SECRET + REFERENCES })
const FIVE = question(2, {
  Question: 'Five option question',
  OptionE: 'Copilot Studio',
  CorrectAnswer: 'A;E',
  QuestionType: 'Multiple Select',
  Domain: 'Platform Components',
  Topic: 'Products',
  Explanation: SECRET,
})
const TRUE_FALSE = question(3, {
  Question: 'True or false question',
  OptionA: 'True',
  OptionB: 'False',
  OptionC: undefined,
  OptionD: undefined,
  CorrectAnswer: 'B',
  QuestionType: 'True/False',
  Domain: 'Business Value',
  Topic: 'Licensing',
  Explanation: SECRET,
})
const RIGHT: Record<string, string[]> = { 'Single question': ['A'], 'Five option question': ['A', 'E'], 'True or false question': ['B'] }
const WRONG: Record<string, string[]> = { 'Single question': ['B'], 'Five option question': ['A', 'B'], 'True or false question': ['A'] }

let graph: FakeGraph

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
})

const heading = (page: Page) => page.getByRole('heading', { level: 2 })
const option = (page: Page, letter: string) => page.locator('fieldset label').filter({ has: page.getByText(letter, { exact: true }) })
const check = (page: Page) => page.getByRole('button', { name: 'Check answer' }).click()
const advance = (page: Page) => page.getByRole('button', { name: /^(Next question|See results)$/ }).click()

async function begin(page: Page, ...questions: Record<string, unknown>[]) {
  questions.forEach((fields) => graph.add(BANK, fields))
  await page.goto('/practice')
  await page.getByRole('button', { name: 'Start practice' }).click()
  await expect(heading(page)).toBeVisible()
}

/** Answers the question on screen and returns its text. */
async function answer(page: Page, choices: Record<string, string[]>) {
  const text = await heading(page).innerText()
  for (const letter of choices[text]) await option(page, letter).click()
  await check(page)
  return text
}

test('uses only active, reviewed and complete questions', async ({ page }) => {
  graph.add(BANK, SINGLE)
  graph.add(BANK, question(4, { IsActive: false }))
  graph.add(BANK, question(5, { ReviewRequired: true }))
  graph.add(BANK, question(6, { OptionB: '', OptionC: '', OptionD: '' }))
  await page.goto('/')
  await page.getByRole('link', { name: 'Quick practice', exact: true }).click()
  await expect(page.getByText('1 question ready to practise')).toBeVisible()
  await page.getByRole('button', { name: 'Start practice' }).click()
  await expect(heading(page)).toHaveText('Single question')
  await expect(page.getByText('Question 1 of 1')).toBeVisible()
})

test('lets the user choose how many questions', async ({ page }) => {
  for (let number = 1; number <= 12; number++) graph.add(BANK, question(number))
  await page.goto('/practice')
  await expect(page.getByRole('radio')).toHaveCount(3)
  await expect(page.getByRole('radio', { name: '10 questions' })).toBeChecked()
  await page.getByText('5', { exact: true }).click()
  await page.getByRole('button', { name: 'Start practice' }).click()
  await expect(page.getByText('Question 1 of 5')).toBeVisible()
})

test('hides the answer until it is submitted, then explains it and locks it', async ({ page }) => {
  await begin(page, SINGLE)
  await expect(page.getByRole('button', { name: 'Check answer' })).toBeDisabled()
  await option(page, 'A').click()
  await option(page, 'B').click()
  await expect(page.getByRole('radio', { checked: true })).toHaveCount(1)
  // Nothing in the page or its saved progress gives the answer away, and right and wrong options look the same.
  const before = await page.evaluate(() => document.documentElement.outerHTML + JSON.stringify(sessionStorage) + JSON.stringify(localStorage))
  expect(before).not.toContain(SECRET)
  expect(before).not.toContain('CorrectAnswer')
  expect(before).not.toContain('Correct answer')
  expect(await option(page, 'A').getAttribute('class')).toBe(await option(page, 'C').getAttribute('class'))

  await check(page)
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible()
  await expect(option(page, 'A')).toContainText('Correct answer')
  await expect(option(page, 'B')).toContainText('Your answer')
  await expect(page.getByText(SECRET)).toBeVisible()
  await expect(page.getByRole('link', { name: /^Training/ })).toHaveAttribute('href', 'https://learn.microsoft.com/training/x/')
  await expect(page.getByRole('link', { name: /^Action Center/ })).toHaveAttribute('href', 'https://learn.microsoft.com/search/?terms=Action%20Center')
  await expect(page.getByRole('radio').first()).toBeDisabled()
})

test('supports five options with several answers', async ({ page }) => {
  await begin(page, FIVE)
  await expect(page.getByText('Select all that apply.')).toBeVisible()
  await expect(page.getByRole('checkbox')).toHaveCount(5)
  for (const letter of ['E', 'C', 'A', 'C']) await option(page, letter).click() // C on, then off again
  await check(page)
  await expect(page.getByRole('heading', { name: 'Correct', exact: true })).toBeVisible()
})

test('some of the correct options are not enough', async ({ page }) => {
  await begin(page, FIVE)
  await option(page, 'A').click()
  await check(page)
  await expect(page.getByRole('heading', { name: 'Not quite' })).toBeVisible()
  await expect(option(page, 'E')).toContainText('Correct answer')
})

test('works with the keyboard, and moves focus to the feedback and the next question', async ({ page }) => {
  await begin(page, TRUE_FALSE, SINGLE)
  await expect(heading(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Space')
  await page.keyboard.press('Enter')
  await expect(page.locator('section[aria-labelledby=feedback-title]')).toBeFocused()
  await advance(page)
  await expect(page.getByText('Question 2 of 2')).toBeVisible()
  await expect(heading(page)).toBeFocused()
})

test('moves between questions, counts answers and survives a refresh', async ({ page }) => {
  await begin(page, SINGLE, FIVE, TRUE_FALSE)
  const questions = page.getByRole('navigation', { name: 'Questions' })
  await expect(page.getByText('0 answered')).toBeVisible()
  const first = await answer(page, RIGHT)
  await expect(page.getByText('1 answered')).toBeVisible()
  await expect(page.getByRole('progressbar', { name: 'Questions answered' })).toBeVisible()
  await advance(page)
  await page.getByRole('button', { name: 'Skip' }).click()
  await expect(page.getByText('Question 3 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByText('Question 2 of 3')).toBeVisible()
  await questions.getByRole('button', { name: 'Question 1, correct' }).click()
  await expect(heading(page)).toHaveText(first)
  await expect(page.getByText(SECRET)).toBeVisible()

  await page.reload()
  await expect(heading(page)).toHaveText(first)
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('Your progress starts with your first assessment')).toBeVisible()
  await page.getByRole('link', { name: 'Quick practice', exact: true }).click()
  await expect(page.getByText('1 answered')).toBeVisible()
  expect(graph.writes).toHaveLength(0)
})

test('scores a finished practice, saves it once and updates the dashboard', async ({ page }) => {
  await begin(page, SINGLE, FIVE, TRUE_FALSE)
  const order: string[] = []
  for (let number = 0; number < 3; number++) {
    const text = await heading(page).innerText()
    order.push(text)
    await answer(page, text === 'Five option question' ? WRONG : RIGHT)
    await advance(page)
  }
  await expect(page.getByRole('heading', { name: 'Practice results' })).toBeFocused()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await expect(page.getByText('2 of 3 questions correct')).toBeVisible()
  const figure = (label: string) => page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')
  await expect(figure('Accuracy')).toHaveText('67%')
  await expect(figure('Correct')).toHaveText('2')
  await expect(figure('Incorrect')).toHaveText('1')
  await expect(figure('Not answered')).toHaveText('0')

  // Three answers, then the attempt, and nothing else. The question bank is never written to.
  expect(graph.writes.map(({ method, url }) => `${method} ${url.split('/').at(-2)}`)).toEqual([...Array(3).fill(`POST ${ANSWERS}`), `POST ${ATTEMPTS}`])
  const ids: Record<string, string> = { 'Single question': 'Q0001', 'Five option question': 'Q0002', 'True or false question': 'Q0003' }
  const attempt = graph.lists[ATTEMPTS][0].fields
  const iso = expect.stringMatching(/^\d{4}-\d\d-\d\dT[\d:.]+Z$/)
  expect(attempt).toEqual({
    Title: 'Quick practice',
    AssessmentID: expect.stringMatching(/^[\da-f-]{36}$/),
    AssessmentName: 'Quick practice',
    AssessmentMode: 'Quick Practice',
    TotalQuestions: 3,
    CorrectAnswers: 2,
    IncorrectAnswers: 1,
    Unanswered: 0,
    Score: 66.67,
    TimeTaken: expect.any(Number),
    SelectedDomains: '[]',
    SelectedTopics: '[]',
    StartedAt: iso,
    CompletedAt: iso,
    Status: 'Completed',
    QuestionIDs: JSON.stringify(order.map((text) => ids[text])),
    TargetScore: 0,
  })
  const five = graph.lists[ANSWERS].find(({ fields }) => fields.QuestionID === 'Q0002')
  expect(five?.fields).toEqual({
    Title: `${attempt.AssessmentID as string}-Q0002`,
    ResponseID: `${attempt.AssessmentID as string}-Q0002`,
    AssessmentID: attempt.AssessmentID,
    QuestionID: 'Q0002',
    QuestionTextSnapshot: 'Five option question',
    SelectedAnswer: 'A;B',
    CorrectAnswer: 'A;E',
    IsCorrect: false,
    IsMarkedForReview: false,
    TimeSpent: expect.any(Number),
    Domain: 'Platform Components',
    Topic: 'Products',
    ExplanationSnapshot: SECRET,
    AttemptedAt: iso,
  })

  await page.reload() // must not save again
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('2 of 3', { exact: true })).toBeVisible()
  expect(graph.writes).toHaveLength(4)
})

test('refreshes a dashboard that was already open', async ({ page }) => {
  graph.add(BANK, SINGLE)
  await page.goto('/')
  await page.getByRole('link', { name: 'Start a quick practice' }).click()
  await page.getByRole('button', { name: 'Start practice' }).click()
  await answer(page, RIGHT)
  await advance(page)
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('1 of 1', { exact: true })).toBeVisible()
})

test('reviews answers and retries only the incorrect ones', async ({ page }) => {
  await begin(page, SINGLE, FIVE, TRUE_FALSE)
  for (let number = 0; number < 3; number++) {
    await answer(page, (await heading(page).innerText()) === 'Single question' ? RIGHT : WRONG)
    await advance(page)
  }
  await page.getByRole('button', { name: /^Incorrect/ }).click()
  await expect(page.locator('details')).toHaveCount(2)
  await page.locator('summary', { hasText: 'Five option question' }).click()
  const review = page.locator('details', { hasText: 'Five option question' })
  await expect(review.getByText('Your answer')).toBeVisible()
  await expect(review.getByText(SECRET)).toBeVisible()

  await page.getByRole('button', { name: 'Retry 2 incorrect' }).click()
  const seen: string[] = []
  for (let number = 0; number < 2; number++) {
    await expect(page.getByText(`Question ${number + 1} of 2`)).toBeVisible()
    seen.push(await answer(page, RIGHT))
    await advance(page)
  }
  expect(seen.sort()).toEqual(['Five option question', 'True or false question'])
  await expect(page.getByText('2 of 2 questions correct')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Retry/ })).toHaveCount(0)
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS].map(({ fields }) => [fields.AssessmentName, fields.Score])).toEqual([['Quick practice', 33.33], ['Quick practice retry', 100]])
})

test('ends early, counting unanswered questions', async ({ page }) => {
  await begin(page, SINGLE, FIVE, TRUE_FALSE)
  await answer(page, RIGHT)
  await page.getByRole('button', { name: 'End practice' }).click()
  await expect(page.getByText('2 questions aren’t answered and will lower your score.')).toBeVisible()
  await page.getByRole('button', { name: 'Keep going' }).click()
  await page.getByRole('button', { name: 'End practice' }).click()
  await page.getByRole('button', { name: 'See results' }).click()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS][0].fields).toMatchObject({ TotalQuestions: 3, CorrectAnswers: 1, IncorrectAnswers: 0, Unanswered: 2, Score: 33.33 })
  expect(graph.lists[ANSWERS]).toHaveLength(1)
})

test('discards a practice without saving', async ({ page }) => {
  await begin(page, SINGLE)
  await page.getByRole('button', { name: 'End practice' }).click()
  await expect(page.getByRole('button', { name: 'See results' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Discard' }).click()
  await expect(page.getByRole('button', { name: 'Start practice' })).toBeVisible()
  expect(graph.writes).toHaveLength(0)
})

for (const [name, status] of [['is refused', 403], ['loses its connection after storing the answer', 0]] as const) {
  test(`keeps the results when a save ${name}, and finishes the save without duplicates`, async ({ page }) => {
    graph.fail = { method: 'POST', list: ANSWERS, status, after: 1 }
    await begin(page, SINGLE, FIVE, TRUE_FALSE)
    for (let number = 0; number < 3; number++) {
      await answer(page, RIGHT)
      await advance(page)
    }
    await expect(page.getByRole('alert')).toContainText('Your results aren’t saved.')
    await expect(page.getByText('3 of 3 questions correct')).toBeVisible()
    expect(graph.lists[ATTEMPTS]).toHaveLength(0)
    expect(graph.lists[ANSWERS]).toHaveLength(status ? 1 : 3)

    await page.getByRole('button', { name: 'New practice' }).click()
    await expect(page.getByText('Continue without saving?')).toBeVisible()
    await page.getByRole('button', { name: 'Stay here' }).click()

    graph.fail = null
    await page.getByRole('button', { name: 'Save again' }).click()
    await expect(page.getByText('Saved to your results')).toBeVisible()
    expect(graph.lists[ANSWERS]).toHaveLength(3)
    expect(graph.lists[ATTEMPTS]).toHaveLength(1)
  })
}

test('can save after a refresh if the first save failed', async ({ page }) => {
  graph.fail = { method: 'POST', list: ATTEMPTS, status: 403 }
  await begin(page, SINGLE)
  await answer(page, RIGHT)
  await advance(page)
  await expect(page.getByRole('alert')).toBeVisible()
  page.on('dialog', (dialog) => void dialog.accept()) // the browser's own warning about unsaved results
  await page.reload()
  graph.fail = null
  await page.getByRole('button', { name: 'Save again' }).click()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ANSWERS]).toHaveLength(1)
  expect(graph.lists[ATTEMPTS]).toHaveLength(1)
})

test('explains an empty bank, and recovers from a loading error', async ({ page }) => {
  graph.fail = { method: 'GET', status: 403 }
  await page.goto('/practice')
  await expect(page.getByText('The questions didn’t load')).toBeVisible()
  graph.fail = null
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('No questions are ready to practise')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the question bank' })).toBeVisible()
})

for (const [name, width, scheme] of [['desktop-light', 1280, 'light'], ['desktop-dark', 1280, 'dark'], ['phone-light', 390, 'light'], ['phone-dark', 360, 'dark']] as const) {
  test(`looks right on ${name}`, async ({ page }) => {
    const shots = process.env.SCREENSHOT_DIR
    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height: 860 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const capture = async (view: string) => {
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
      await page.waitForTimeout(250)
      if (shots) await page.screenshot({ path: `${shots}/${view}-${name}.png`, fullPage: true })
    }
    const long = {
      Question: 'A company wants to let its field staff record site inspections on a phone, including photos, and have a manager approve each one.\n\nWhich two products should the company use?',
      OptionB: 'Power Automate, with an approval flow that notifies the manager and records the decision against the inspection',
      OptionE: 'Copilot Studio',
      CorrectAnswer: 'A;B',
      QuestionType: 'Multiple Select',
      Explanation: `Power Apps provides the mobile app, and Power Automate runs the approval.\n\nThe other products don’t collect data from a form.${REFERENCES}`,
    }
    for (let number = 1; number <= 24; number++) graph.add(BANK, question(number, long))
    await page.goto('/practice')
    await page.getByText('20', { exact: true }).click()
    await capture('practice-setup')
    await page.getByRole('button', { name: 'Start practice' }).click()
    await option(page, 'A').click()
    await option(page, 'B').click()
    await capture('practice-question')
    await check(page)
    await advance(page)
    await option(page, 'A').click()
    await option(page, 'D').click()
    await check(page)
    await capture('practice-feedback')
    await page.getByRole('button', { name: 'End practice' }).click()
    await page.getByRole('button', { name: 'See results' }).click()
    await expect(page.getByText('Saved to your results')).toBeVisible()
    await page.getByRole('button', { name: /^Incorrect/ }).click()
    await page.locator('summary').first().click()
    await capture('practice-results')
    expect(errors).toEqual([])
  })
}
