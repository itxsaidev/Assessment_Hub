import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { FakeGraph, question } from './fake-graph.ts'

const BANK = 'PL900_QuestionBank'
const ATTEMPTS = 'PL900_AssessmentAttempts'
const ANSWERS = 'PL900_AssessmentAnswers'
const SECRET = 'Only shown after the exam.'
const DOMAINS = ['Business Value', 'Platform Components', 'Power Apps', 'Power Automate', 'Copilot Studio']
const START = new Date('2026-12-20T09:00:00Z')

// Every third question has five options and two answers, and every third is true or false.
const KINDS = [
  { CorrectAnswer: 'A', QuestionType: 'Single Select' },
  { CorrectAnswer: 'B;E', QuestionType: 'Multiple Select', OptionE: 'Copilot Studio' },
  { CorrectAnswer: 'B', QuestionType: 'True/False', OptionA: 'True', OptionB: 'False', OptionC: undefined, OptionD: undefined },
]
const make = (number: number) =>
  question(number, {
    ...KINDS[number % 3],
    Question: `Exam question ${number}`,
    Domain: DOMAINS[number % 5],
    Explanation: `${SECRET}\n\nMicrosoft Learn references:\n- Training | Microsoft Learn (https://learn.microsoft.com/training/x/)`,
  })

let graph: FakeGraph

test.beforeEach(async ({ page }) => {
  graph = await new FakeGraph().attach(page)
})

const heading = (page: Page) => page.getByRole('heading', { level: 2 })
const timer = (page: Page) => page.getByRole('timer')
const panel = (page: Page) => page.getByRole('navigation', { name: 'Questions' })
const option = (page: Page, letter: string) => page.locator('fieldset label').filter({ has: page.getByText(letter, { exact: true }) })
const next = (page: Page) => page.getByRole('button', { name: 'Next', exact: true })
const figure = (page: Page, label: string) => page.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')

const startedAt = async (page: Page) => Date.parse(await page.evaluate(() => JSON.parse(localStorage.getItem('pl900-mock-exam:user-1') ?? '').session.startedAt as string))

async function begin(page: Page, count = 50) {
  for (let number = 1; number <= count; number++) graph.add(BANK, make(number))
  await page.goto('/exam')
  await page.getByRole('button', { name: 'Start exam' }).click()
  await expect(heading(page)).toBeVisible()
}

/** Answers the question on screen, rightly or wrongly, and returns its number in the bank. */
async function answer(page: Page, right = true) {
  const number = Number(/\d+/.exec(await heading(page).innerText())?.[0])
  const letters = KINDS[number % 3].CorrectAnswer.split(';')
  for (const letter of right ? letters : [letters[0] === 'A' ? 'B' : 'A']) await option(page, letter).click()
  return number
}

async function submit(page: Page) {
  await page.getByRole('button', { name: 'Submit exam' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Submit exam' }).click()
  await expect(page.getByRole('heading', { name: 'Mock exam results' })).toBeVisible()
}

test('needs 50 ready questions, and counts only those', async ({ page }) => {
  for (let number = 1; number <= 49; number++) graph.add(BANK, make(number))
  graph.add(BANK, { ...make(50), IsActive: false })
  graph.add(BANK, { ...make(51), ReviewRequired: true })
  graph.add(BANK, { ...make(52), OptionB: '' })
  await page.goto('/exam')
  await expect(page.getByText('50 questions, 60 minutes')).toBeVisible()
  await expect(page.getByText('1 more question needed before you can start')).toBeVisible()
  await expect(page.getByText(/49 are ready/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start exam' })).toHaveCount(0)
})

test('starts the clock only when the exam starts, and counts down', async ({ page }) => {
  await page.clock.install({ time: START })
  for (let number = 1; number <= 60; number++) graph.add(BANK, make(number))
  await page.goto('/')
  await page.getByRole('link', { name: 'Mock exam', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Start exam' })).toBeVisible()
  await page.clock.fastForward('10:00') // reading the instructions
  await page.getByRole('button', { name: 'Start exam' }).click()
  await expect(timer(page)).toHaveText(/^(60:00|59:5\d)$/)
  const started = await startedAt(page)
  expect(started).toBeGreaterThanOrEqual(START.getTime() + 600_000)
  await expect(page.getByRole('heading', { name: 'Microsoft Power Platform Fundamentals (PL-900)' })).toBeVisible()
  await expect(page.getByText('Question 1 of 50')).toBeVisible()
  await expect(page.getByRole('navigation', { name: 'Main' })).toHaveCount(0)
  await page.clock.pauseAt(started + 60_000)
  await page.clock.runFor(250)
  await expect(timer(page)).toHaveText('59:00')
  await page.clock.runFor(1000)
  await expect(timer(page)).toHaveText('58:59')
})

test('warns at 15 and 5 minutes, then submits itself at zero', async ({ page }) => {
  await page.clock.install({ time: START })
  await begin(page)
  const started = await startedAt(page)
  const leave = async (seconds: number) => {
    await page.clock.pauseAt(started + (3600 - seconds) * 1000)
    await page.clock.runFor(500)
  }
  await answer(page)
  await leave(902)
  await expect(page.getByText('15 minutes or less left.')).toHaveCount(0)
  await leave(900)
  await expect(page.getByText('15 minutes or less left.')).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(page.getByText('15 minutes or less left.')).toHaveCount(0)
  await leave(300)
  await expect(page.getByText('5 minutes or less left.', { exact: true })).toBeVisible()
  await leave(2)
  await page.getByRole('button', { name: 'Submit exam' }).click() // an open dialog must not stop the clock
  await expect(page.getByRole('alertdialog')).toBeVisible()
  expect(graph.writes).toHaveLength(0)

  await page.clock.runFor(3000)
  await page.clock.resume()
  await expect(page.getByRole('heading', { name: 'Mock exam results' })).toBeVisible()
  await expect(page.getByText(/Time ran out, so the exam was submitted for you after 60 minutes/)).toBeVisible()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS]).toHaveLength(1)
  expect(graph.lists[ATTEMPTS][0].fields).toMatchObject({ CorrectAnswers: 1, Unanswered: 49, TimeTaken: 3600, Status: 'Completed' })
  expect(graph.lists[ANSWERS]).toHaveLength(1)
})

test('shows which questions are answered, seen, new and current', async ({ page }) => {
  await begin(page)
  const state = (number: number, name: string) => panel(page).getByRole('button', { name: `Question ${number}, ${name}`, exact: true })
  await expect(panel(page).getByRole('button', { name: /^Question \d+,/ })).toHaveCount(50)
  await expect(state(1, 'visited, not answered')).toHaveAttribute('aria-current', 'step')
  await expect(state(2, 'not visited')).toBeVisible()
  await answer(page)
  await expect(state(1, 'answered')).toBeVisible()
  await next(page).click()
  await next(page).click()
  await expect(page.getByText('Question 3 of 50')).toBeVisible()
  await expect(state(2, 'visited, not answered')).toBeVisible()
  await expect(state(3, 'visited, not answered')).toHaveAttribute('aria-current', 'step')
  await state(50, 'not visited').click()
  await expect(next(page)).toBeDisabled()
  await panel(page).getByRole('button', { name: 'Next unanswered question' }).click()
  await expect(page.getByText('Question 2 of 50')).toBeVisible()
  await page.getByRole('button', { name: 'Previous' }).click()
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await expect(page.getByText('1 answered', { exact: true })).toBeVisible()
})

test('keeps answers changeable, and gives nothing away before the end', async ({ page }) => {
  await begin(page)
  const seen = new Set<string>()
  while (seen.size < 3) {
    const type = KINDS[Number(/\d+/.exec(await heading(page).innerText())?.[0]) % 3].QuestionType
    if (!seen.has(type)) {
      seen.add(type)
      const inputs = page.locator('fieldset input')
      await expect(inputs).toHaveCount({ 'Single Select': 4, 'Multiple Select': 5, 'True/False': 2 }[type] ?? 0)
      const several = type === 'Multiple Select'
      await option(page, 'A').click()
      await option(page, 'B').click()
      await expect(page.locator('fieldset input:checked')).toHaveCount(several ? 2 : 1)
      if (several) await option(page, 'A').click()
      await expect(option(page, 'B').locator('input')).toBeChecked()
      await expect(option(page, 'A').locator('input')).not.toBeChecked()
      const visible = await page.evaluate(() => document.documentElement.outerHTML + JSON.stringify(sessionStorage) + JSON.stringify(localStorage))
      for (const clue of [SECRET, 'CorrectAnswer', 'Correct answer', 'Microsoft Learn references']) expect(visible).not.toContain(clue)
    }
    const before = await heading(page).innerText()
    await next(page).click()
    await expect(heading(page)).not.toHaveText(before)
  }
})

test('submits only after confirming, then scores, saves and reviews all 50', async ({ page }) => {
  test.slow()
  await begin(page, 55)
  const right: number[] = [], wrong: number[] = [], skipped: number[] = []
  for (let position = 0; position < 50; position++) {
    await expect(page.getByText(`Question ${position + 1} of 50`)).toBeVisible()
    if (position < 35) right.push(await answer(page))
    else if (position < 45) wrong.push(await answer(page, false))
    else skipped.push(Number(/\d+/.exec(await heading(page).innerText())?.[0]))
    if (position < 49) await next(page).click()
  }
  expect(new Set([...right, ...wrong, ...skipped]).size).toBe(50)

  const dialog = page.getByRole('alertdialog')
  await page.getByRole('button', { name: 'Submit exam' }).click()
  await expect(dialog.locator('dd')).toHaveText(['50', '45', '5'])
  await expect(dialog.getByText('This ends the exam.', { exact: false })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'Return to exam' })).toBeFocused() // so Enter can't submit by accident
  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Submit exam' }).click()
  await dialog.getByRole('button', { name: 'Review unanswered' }).click()
  await expect(page.getByText('Question 46 of 50')).toBeVisible()
  expect(graph.writes).toHaveLength(0)
  await page.getByRole('button', { name: 'Submit exam' }).click()
  await dialog.getByRole('button', { name: 'Submit exam' }).dblclick()

  await expect(page.getByRole('heading', { name: 'Mock exam results' })).toBeVisible()
  await expect(page.getByText('35 of 50 questions correct')).toBeVisible()
  await expect(page.getByText('70%', { exact: true })).toBeVisible()
  for (const [label, value] of [['Total questions', '50'], ['Correct', '35'], ['Incorrect', '10'], ['Not answered', '5'], ['Accuracy', '78%']]) {
    await expect(figure(page, label)).toHaveText(value)
  }
  // Worked out here from the bank, not from the app
  for (const [index, domain] of DOMAINS.entries()) {
    const of = (numbers: number[]) => numbers.filter((number) => number % 5 === index).length
    const total = of(right) + of(wrong) + of(skipped)
    await expect(page.locator('[data-slot=card]', { hasText: 'Score by domain' }).getByRole('listitem').filter({ hasText: domain })).toContainText(`${of(right)} of ${total} (${Math.round((of(right) / total) * 100)}%)`)
  }

  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.writes.every(({ method, url }) => method === 'POST' && !url.includes(BANK))).toBe(true)
  expect(graph.writes).toHaveLength(46)
  expect(graph.writes.at(-1)?.url).toContain(ATTEMPTS)
  const attempt = graph.lists[ATTEMPTS][0].fields
  expect(attempt).toMatchObject({
    AssessmentName: 'Mock exam (60 minutes)',
    AssessmentMode: 'Full Mock Exam',
    TotalQuestions: 50,
    CorrectAnswers: 35,
    IncorrectAnswers: 10,
    Unanswered: 5,
    Score: 70,
    Status: 'Completed',
  })
  expect(JSON.parse(attempt.QuestionIDs as string)).toHaveLength(50)
  const saved = graph.lists[ANSWERS].map(({ fields }) => fields)
  expect(saved).toHaveLength(45)
  expect(new Set(saved.map((fields) => fields.ResponseID)).size).toBe(45)
  for (const fields of saved) {
    const number = Number((fields.QuestionID as string).slice(1))
    expect(fields).toMatchObject({ AssessmentID: attempt.AssessmentID, CorrectAnswer: KINDS[number % 3].CorrectAnswer, IsCorrect: right.includes(number) })
  }

  await expect(page.locator('details')).toHaveCount(50)
  await page.getByRole('button', { name: /^Incorrect/ }).click()
  await expect(page.locator('details')).toHaveCount(10)
  const review = page.locator('details').first()
  await review.locator('summary').click()
  await expect(review.getByText('Your answer')).toBeVisible()
  await expect(review.getByText('Correct answer').first()).toBeVisible()
  await expect(review.getByText(SECRET)).toBeVisible()
  await expect(review.getByRole('link', { name: /^Training/ })).toBeVisible()

  await page.reload() // must not save again
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await page.getByRole('link', { name: 'Dashboard' }).click()
  await expect(page.getByText('35 of 50', { exact: true })).toBeVisible()
  expect(graph.writes).toHaveLength(46)

  await page.getByRole('link', { name: 'Mock exam', exact: true }).click()
  await page.getByRole('button', { name: 'Practise 10 incorrect' }).click()
  await expect(page.getByRole('heading', { name: 'Quick practice retry' })).toBeVisible()
  await expect(page.getByText('Question 1 of 10')).toBeVisible()
  expect(wrong).toContain(Number(/\d+/.exec(await heading(page).innerText())?.[0]))
})

test('survives a refresh, a closed tab and other pages without resetting the clock', async ({ page, context }) => {
  test.slow() // loads the whole app seven times
  await begin(page)
  const first = await heading(page).innerText()
  await answer(page)
  await next(page).click()
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pl900-mock-exam:user-1') ?? '').session as { startedAt: string; questionIds: string[] })
  const before = await saved()

  await page.reload()
  await expect(page.getByText('Question 2 of 50')).toBeVisible()
  await expect(page.getByText('1 answered', { exact: true })).toBeVisible()
  for (const path of ['/', '/questions', '/practice', '/exam']) {
    await page.goto(path)
    await expect(page).toHaveURL(/\/exam\/session$/)
    await expect(page.getByText('Question 2 of 50')).toBeVisible()
  }
  await page.close()
  const reopened = await context.newPage()
  await graph.attach(reopened)
  await reopened.goto('/')
  await expect(reopened.getByText('Question 2 of 50')).toBeVisible()
  await reopened.getByRole('button', { name: 'Previous' }).click()
  await expect(heading(reopened)).toHaveText(first)
  await expect(reopened.locator('fieldset input:checked').first()).toBeVisible()
  const after = await reopened.evaluate(() => JSON.parse(localStorage.getItem('pl900-mock-exam:user-1') ?? '').session as { startedAt: string; questionIds: string[] })
  expect([after.startedAt, after.questionIds]).toEqual([before.startedAt, before.questionIds])
  expect(graph.writes).toHaveLength(0)
})

test('submits an exam that ended while the app was closed', async ({ page }) => {
  await begin(page)
  await answer(page)
  await page.evaluate(() => {
    const key = 'pl900-mock-exam:user-1'
    const exam = JSON.parse(localStorage.getItem(key) ?? '')
    exam.session.startedAt = new Date(Date.now() - 3 * 3_600_000).toISOString()
    localStorage.setItem(key, JSON.stringify(exam))
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Mock exam results' })).toBeVisible()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  const { StartedAt, CompletedAt, TimeTaken, CorrectAnswers } = graph.lists[ATTEMPTS][0].fields
  expect(Date.parse(CompletedAt as string) - Date.parse(StartedAt as string)).toBe(3_600_000)
  expect([TimeTaken, CorrectAnswers]).toEqual([3600, 1])
})

test('finishes a failed save when the app is opened again, without duplicates', async ({ page }) => {
  graph.fail = { method: 'POST', list: ANSWERS, status: 0, after: 1 }
  await begin(page)
  for (let number = 0; number < 6; number++) {
    await answer(page)
    await next(page).click()
  }
  await submit(page)
  await expect(page.getByRole('alert')).toContainText('Your results aren’t saved.')
  await expect(page.getByText('6 of 50 questions correct')).toBeVisible()
  expect(graph.lists[ATTEMPTS]).toHaveLength(0)
  await page.getByRole('button', { name: 'New exam' }).click()
  await expect(page.getByText('Discard this exam?')).toBeVisible()
  await page.getByRole('button', { name: 'Stay here' }).click()

  graph.fail = null
  page.on('dialog', (dialog) => void dialog.accept()) // the browser's own warning about unsaved results
  await page.goto('/')
  await expect(page.getByText('6 of 50', { exact: true })).toBeVisible()
  expect(graph.lists[ANSWERS]).toHaveLength(6)
  expect(graph.lists[ATTEMPTS]).toHaveLength(1)
})

test('works offline to the end, and saves when the connection returns', async ({ page, context }) => {
  await begin(page)
  await answer(page)
  await context.setOffline(true)
  await next(page).click()
  await answer(page)
  // The results page loads on demand from the development server, so let only that through.
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await context.setOffline(false)
  await page.evaluate(() => window.dispatchEvent(new Event('offline')))
  await submit(page)
  await expect(page.getByText('You’re offline. Your results will save when you reconnect.')).toBeVisible()
  expect(graph.writes).toHaveLength(0)
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS]).toHaveLength(1)
  expect(graph.lists[ANSWERS]).toHaveLength(2)
})

test('two tabs share one exam and save it once', async ({ page, context }) => {
  await begin(page)
  const second = await context.newPage()
  await graph.attach(second)
  await second.goto('/exam/session')
  await answer(page)
  await expect(second.getByText('1 answered', { exact: true })).toBeVisible()
  await submit(page)
  await expect(second.getByRole('heading', { name: 'Mock exam results' })).toBeVisible()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await expect(second.getByText('Saved to your results')).toBeVisible()
  expect(graph.lists[ATTEMPTS]).toHaveLength(1)
  expect(graph.lists[ANSWERS]).toHaveLength(1)
  expect(graph.writes).toHaveLength(2)
})

test('keeps the exam when its questions fail to load', async ({ page }) => {
  await begin(page)
  await answer(page)
  graph.fail = { method: 'GET', status: 403 }
  await page.reload()
  await expect(page.getByText('Your answers are safe in this browser. The clock is still running.')).toBeVisible()
  graph.fail = null
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByText('1 answered', { exact: true })).toBeVisible()
})

test('asks before replacing an unfinished practice, and can start a new exam', async ({ page }) => {
  for (let number = 1; number <= 50; number++) graph.add(BANK, make(number))
  await page.goto('/practice')
  await page.getByRole('button', { name: 'Start practice' }).click()
  await page.getByRole('link', { name: 'Mock exam', exact: true }).click()
  await page.getByRole('button', { name: 'Start exam' }).click()
  await answer(page, false)
  await submit(page)
  await page.getByRole('button', { name: 'Practise 1 incorrect' }).click()
  await expect(page.getByText('Replace your current practice?')).toBeVisible()
  await page.getByRole('button', { name: 'Stay here' }).click()
  await expect(page.getByText('Saved to your results')).toBeVisible()
  await page.getByRole('button', { name: 'New exam' }).click()
  await expect(page.getByRole('button', { name: 'Start exam' })).toBeVisible()
})

for (const [name, width, scheme] of [['desktop-light', 1280, 'light'], ['desktop-dark', 1280, 'dark'], ['phone-light', 390, 'light'], ['phone-dark', 360, 'dark']] as const) {
  test(`looks right on ${name}`, async ({ page }) => {
    const shots = process.env.SCREENSHOT_DIR
    const errors: string[] = []
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height: 800 })
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
    const capture = async (view: string, fullPage = false) => {
      await page.waitForTimeout(300) // for the picture only: lets panels finish sliding in
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0)
      if (shots) await page.screenshot({ path: `${shots}/${view}-${name}.png`, fullPage })
    }
    const phone = width < 640
    for (let number = 1; number <= 50; number++) {
      graph.add(BANK, {
        ...question(number, KINDS[1]),
        Domain: DOMAINS[number % 5],
        Question: 'A company wants to let its field staff record site inspections on a phone, including photos, and have a manager approve each one.\n\nWhich two products should the company use?',
        OptionB: 'Power Automate, with an approval flow that notifies the manager and records the decision against the inspection',
      })
    }
    await page.goto('/exam')
    await expect(page.getByRole('button', { name: 'Start exam' })).toBeVisible()
    await capture('exam-start', true)
    await page.getByRole('button', { name: 'Start exam' }).click()
    for (let number = 0; number < 9; number++) {
      if (number % 4 !== 3) await option(page, number % 3 ? 'A' : 'B').click()
      if (number % 4 !== 3 && !(number % 3)) await option(page, 'E').click()
      await next(page).click()
    }
    await option(page, 'A').click()
    // Shows the 5-minute warning without waiting for it
    await page.evaluate(() => {
      const key = 'pl900-mock-exam:user-1'
      const exam = JSON.parse(localStorage.getItem(key) ?? '')
      exam.session.startedAt = new Date(Date.now() - 56 * 60_000).toISOString()
      localStorage.setItem(key, JSON.stringify(exam))
    })
    await capture('exam-question')
    await page.reload()
    await expect(page.getByText('5 minutes or less left.', { exact: true })).toBeVisible()
    await capture('exam-warning')
    await page.getByRole('button', { name: 'Dismiss' }).click()
    await expect(page.getByText('5 minutes or less left.', { exact: true })).toHaveCount(0)
    if (phone) {
      await page.getByRole('button', { name: 'Show all questions' }).click()
      await capture('exam-panel')
      await panel(page).getByRole('button', { name: /^Question 4,/ }).click()
      await expect(page.getByText('Question 4 of 50')).toBeVisible()
    }
    await page.getByRole('button', { name: phone ? 'Submit' : 'Submit exam' }).click()
    await capture('exam-submit')
    const dialog = page.getByRole('alertdialog')
    expect(await dialog.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0) // its buttons fit
    await page.getByRole('alertdialog').getByRole('button', { name: 'Submit exam' }).click()
    await expect(page.getByText('Saved to your results')).toBeVisible()
    await capture('exam-results', true)
    expect(errors).toEqual([])
  })
}
