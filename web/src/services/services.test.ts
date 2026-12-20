import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthRequiredError } from '@/auth/types'

const getAccessToken = vi.hoisted(() => vi.fn(async (_force?: boolean) => 'token'))
vi.mock('@/auth/auth-client', () => ({ getAccessToken }))
vi.mock('@/config', () => ({ config: { siteUrl: 'https://contoso.sharepoint.com/sites/Task' } }))

import { graphRequest } from './graph-client'
import { createListRepository, odataString } from './list-repository'

const fetchMock = vi.fn<typeof fetch>()
const reply = (status: number, body?: unknown, headers?: Record<string, string>) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers })
const sent = (call: number) => {
  const [url, init] = fetchMock.mock.calls[call]
  return { url: decodeURIComponent(String(url)), init: init!, body: init?.body ? JSON.parse(String(init.body)) : undefined }
}

beforeEach(() => {
  // Retries wait for seconds in real life; run those timers immediately.
  vi.stubGlobal('setTimeout', (run: () => void) => queueMicrotask(run))
  fetchMock.mockReset()
  getAccessToken.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})

describe('graphRequest', () => {
  it('waits and repeats a throttled write', async () => {
    fetchMock.mockResolvedValueOnce(reply(429, {}, { 'Retry-After': '1' })).mockResolvedValueOnce(reply(201, { ok: 1 }))
    expect(await graphRequest('/x', { method: 'POST', body: {} })).toEqual({ ok: 1 })
  })
  it('never repeats a write that may have been processed', async () => {
    fetchMock.mockRejectedValue(new TypeError('network'))
    await expect(graphRequest('/x', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
  it('repeats a read after a network failure', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(reply(200, { ok: 1 }))
    expect(await graphRequest('/x')).toEqual({ ok: 1 })
  })
  it('renews the token once on 401, then asks for sign-in', async () => {
    fetchMock.mockImplementation(async () => reply(401, {}))
    await expect(graphRequest('/x')).rejects.toBeInstanceOf(AuthRequiredError)
    expect(getAccessToken.mock.calls).toEqual([[false], [true]])
  })
  it('never sends the token to another host', async () => {
    await expect(graphRequest('https://evil.example/x')).rejects.toThrow('Refusing')
    await expect(graphRequest('https://graph.microsoft.com.evil.example/v1.0/x')).rejects.toThrow('Refusing')
    expect(fetchMock).not.toHaveBeenCalled()
  })
  it('explains a duplicate ID and an edit conflict', async () => {
    fetchMock.mockResolvedValueOnce(reply(400, { error: { message: 'fields with unique constraints already has the value' } }))
    await expect(graphRequest('/x', { method: 'POST' })).rejects.toThrow('already in use')
    fetchMock.mockResolvedValueOnce(reply(412, {}))
    await expect(graphRequest('/x', { method: 'PATCH' })).rejects.toThrow('Someone else changed')
  })
})

describe('list repository', () => {
  const repository = createListRepository('Things', { Key: '', Note: '', Count: 0, On: true }, 'Key')

  it('follows paging, fills in empty columns and keeps the author', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (String(url).includes(':/sites/')) return reply(200, { id: 'SITE' })
      if (String(url).includes('page2')) return reply(200, { value: [{ id: '2', eTag: 'e2', fields: { Key: 'b', On: false } }] })
      return reply(200, {
        value: [{ id: '1', eTag: 'e1', createdBy: { user: { id: 'U', email: 'u@x' } }, fields: { Key: 'a', Count: 3, Extra: 1 } }],
        '@odata.nextLink': 'https://graph.microsoft.com/v1.0/page2',
      })
    })
    expect(await repository.list()).toEqual([
      { Key: 'a', Note: '', Count: 3, On: true, itemId: '1', etag: 'e1', authorId: 'U', authorEmail: 'u@x' },
      { Key: 'b', Note: '', Count: 0, On: false, itemId: '2', etag: 'e2', authorId: undefined, authorEmail: undefined },
    ])
  })
  it('creates without empty columns, and keeps false and 0', async () => {
    fetchMock.mockResolvedValueOnce(reply(201, {}))
    await repository.create({ Key: 'a', Note: '', Count: 0, On: false })
    expect(sent(0).url).toMatch(/\/sites\/SITE\/lists\/Things\/items$/)
    expect(sent(0).body).toEqual({ fields: { Title: 'a', Key: 'a', Count: 0, On: false } })
  })
  it('updates only what changed, clears blanks and guards with the ETag', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}))
    await repository.update('7', { Note: '' }, '"e7"')
    expect(sent(0).url).toMatch(/\/items\/7\/fields$/)
    expect(sent(0).body).toEqual({ Note: null })
    expect((sent(0).init.headers as Record<string, string>)['If-Match']).toBe('"e7"')
  })
  it('deletes by item id', async () => {
    fetchMock.mockResolvedValueOnce(reply(204))
    await repository.remove('7')
    expect(sent(0).init.method).toBe('DELETE')
  })
  it('escapes quotes in filters', () => expect(odataString("O'Brien")).toBe("'O''Brien'"))
})
