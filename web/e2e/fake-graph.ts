import type { Page, Route } from '@playwright/test'

type Fields = Record<string, unknown>
interface Item {
  id: string
  version: number
  author: string
  fields: Fields
}

/** Required columns of each list. The first one must also be unique. */
const REQUIRED: Record<string, string[]> = {
  PL900_QuestionBank: ['QuestionID', 'Question', 'OptionA', 'OptionB', 'CorrectAnswer', 'Topic'],
  PL900_AssessmentAttempts: ['AssessmentID', 'AssessmentName', 'StartedAt'],
  PL900_AssessmentAnswers: ['ResponseID', 'AssessmentID', 'QuestionID', 'Domain', 'AttemptedAt'],
}

/** In-memory Microsoft Graph that enforces the rules of the real lists: unique keys, required columns and ETags. */
export class FakeGraph {
  readonly lists: Record<string, Item[]> = { PL900_QuestionBank: [], PL900_AssessmentAttempts: [], PL900_AssessmentAnswers: [] }
  readonly writes: { method: string; url: string; body: Fields | null }[] = []
  /** Makes matching requests fail with an HTTP status. 0 stores a new item but drops the connection before replying. */
  fail: { method: string; status: number; list?: string; after?: number } | null = null
  private nextId = 1

  async attach(page: Page) {
    await page.route('https://graph.microsoft.com/**', (route) => this.handle(route))
    return this
  }

  add(list: string, fields: Fields, author = 'user-1') {
    this.lists[list].push({ id: String(this.nextId++), version: 1, author, fields })
  }

  private async handle(route: Route) {
    const request = route.request()
    const method = request.method()
    const url = new URL(request.url())
    const reply = (status: number, json?: unknown) =>
      route.fulfill({ status, json, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } })
    const error = (status: number, message = '') => reply(status, { error: { code: 'x', message } })

    if (method === 'OPTIONS') return reply(204)
    const body = request.postDataJSON() as { fields?: Fields } | Fields | null
    if (method !== 'GET') this.writes.push({ method, url: url.pathname, body: body as Fields })
    if (request.headers().authorization !== 'Bearer test-token') return error(401)
    const failing = this.fail?.method === method && url.pathname.includes(this.fail.list ?? '') && (this.fail.after ?? 0) <= 0
    if (this.fail?.method === method && url.pathname.includes(this.fail.list ?? '') && this.fail.after) this.fail.after--
    if (failing && this.fail?.status) return error(this.fail.status)
    if (url.pathname.includes(':/sites/')) return reply(200, { id: 'site-1' })

    const match = /\/lists\/(\w+)\/items(?:\/(\d+))?(\/fields)?$/.exec(url.pathname)
    const items = match && this.lists[match[1]]
    if (!match || !items) return error(404)
    const json = (item: Item) => ({ id: item.id, eTag: `"${item.id},${item.version}"`, createdBy: { user: { id: item.author } }, fields: item.fields })

    if (!match[2]) {
      if (method === 'GET') {
        const wanted = [...(url.searchParams.get('$filter') ?? '').matchAll(/eq '([^']*)'/g)].map((found) => found[1])
        const found = items.filter((item) => wanted.length === 0 || wanted.includes(String(item.fields.AssessmentID)))
        if (url.searchParams.get('$orderby')) found.sort((a, b) => String(b.fields.StartedAt).localeCompare(String(a.fields.StartedAt)))
        return reply(200, { value: found.map(json) })
      }
      const fields = (body as { fields: Fields }).fields
      const required = REQUIRED[match[1]]
      if (items.some((item) => item.fields[required[0]] === fields[required[0]])) {
        return error(400, 'One or more fields with unique constraints already has the provided value.')
      }
      if (required.some((key) => !fields[key])) return error(400, 'Missing required field')
      this.add(match[1], fields)
      if (failing) return route.abort()
      return reply(201, json(items[items.length - 1]))
    }

    const item = items.find((each) => each.id === match[2])
    if (!item) return error(404)
    if (method === 'DELETE') {
      items.splice(items.indexOf(item), 1)
      return reply(204)
    }
    const ifMatch = request.headers()['if-match']
    if (ifMatch && ifMatch !== json(item).eTag) return error(412)
    Object.assign(item.fields, body)
    item.version++
    return reply(200, item.fields)
  }
}

export function question(number: number, fields: Fields = {}): Fields {
  return {
    QuestionID: `Q${String(number).padStart(4, '0')}`,
    Question: 'Which Power Platform product lets a business analyst build a custom app without writing code?',
    OptionA: 'Power Apps',
    OptionB: 'Power BI',
    OptionC: 'Azure Functions',
    OptionD: 'Visual Studio',
    CorrectAnswer: 'A',
    Explanation: 'Power Apps is the low-code app builder in the Power Platform.',
    Domain: 'Power Apps',
    Topic: 'Canvas apps',
    Difficulty: 'Easy',
    QuestionType: 'Single Select',
    IsBookmarked: false,
    IsActive: true,
    ReviewRequired: false,
    ...fields,
  }
}
