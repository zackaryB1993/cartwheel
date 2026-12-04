import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkBackend } from './client'

afterEach(() => vi.unstubAllGlobals())

const stubFetch = (impl: () => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(impl))

describe('checkBackend', () => {
  it('is true when the backend reports ok', async () => {
    stubFetch(async () => Response.json({ status: 'ok' }))
    expect(await checkBackend()).toBe(true)
  })

  it('is false when the backend returns an error status', async () => {
    stubFetch(async () => new Response('nope', { status: 500 }))
    expect(await checkBackend()).toBe(false)
  })

  it('is false when the backend cannot be reached', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(await checkBackend()).toBe(false)
  })

  it('is false when the reply is not the expected shape', async () => {
    stubFetch(async () => Response.json({ hello: 'world' }))
    expect(await checkBackend()).toBe(false)
  })
})
