import { afterEach, describe, expect, it, vi } from 'vitest'
import { checkBackend, requestCutouts } from './client'

afterEach(() => vi.unstubAllGlobals())

const stubFetch = (impl: (url: string, init?: RequestInit) => Promise<Response>) => {
  const mock = vi.fn(impl)
  vi.stubGlobal('fetch', mock)
  return mock
}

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

describe('requestCutouts', () => {
  const request = {
    image: new Blob(['image'], { type: 'image/png' }),
    masks: [new Blob(['one']), new Blob(['two'])],
    edges: 'hard' as const,
  }

  it('sends the image, every mask and the edge style as a form', async () => {
    const fetchMock = stubFetch(async () =>
      Response.json({ width: 4, height: 2, combined: btoa('all'), people: [btoa('a'), btoa('b')] }),
    )

    await requestCutouts(request)

    const [url, init] = fetchMock.mock.calls[0]!
    const form = init!.body as FormData
    expect(url).toBe('/api/cutout')
    expect(init!.method).toBe('POST')
    expect(form.get('image')).toBeInstanceOf(Blob)
    expect(form.getAll('mask')).toHaveLength(2)
    expect(form.get('edges')).toBe('hard')
  })

  it('turns the reply into PNG files', async () => {
    stubFetch(async () =>
      Response.json({ width: 4, height: 2, combined: btoa('all'), people: [btoa('a'), btoa('b')] }),
    )

    const cutouts = await requestCutouts(request)

    expect([cutouts.width, cutouts.height]).toEqual([4, 2])
    expect(cutouts.combined.type).toBe('image/png')
    expect(await cutouts.combined.text()).toBe('all')
    expect(await Promise.all(cutouts.people.map((person) => person.text()))).toEqual(['a', 'b'])
  })

  it("passes on the backend's error message", async () => {
    stubFetch(async () => Response.json({ error: 'Select at least one person.' }, { status: 400 }))
    await expect(requestCutouts(request)).rejects.toThrow('Select at least one person.')
  })

  it('gives a general message when the error has no explanation', async () => {
    stubFetch(async () => new Response('bad gateway', { status: 502 }))
    await expect(requestCutouts(request)).rejects.toThrow('The backend could not make the cutout.')
  })

  it('says so when the backend cannot be reached', async () => {
    stubFetch(async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(requestCutouts(request)).rejects.toThrow('could not be reached')
  })

  it('rejects a reply of the wrong shape', async () => {
    stubFetch(async () => Response.json({ combined: 5 }))
    await expect(requestCutouts(request)).rejects.toThrow('does not understand')
  })
})
