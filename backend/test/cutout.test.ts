import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app'
import { config } from '../src/config'
import { maskImage, readRgba, solidImage } from './helpers'

const app = buildApp()
afterAll(() => app.close())

const RED = { r: 200, g: 30, b: 30 }

type Parts = { image?: Blob; masks?: Blob[]; edges?: string }

/** Sends a cutout request the way a browser would. */
async function send({ image, masks = [], edges }: Parts) {
  const form = new FormData()
  if (image) form.append('image', image, 'picture')
  for (const mask of masks) form.append('mask', mask, 'mask.png')
  if (edges !== undefined) form.append('edges', edges)

  // Response turns the form into the raw bytes and header a browser sends.
  const encoded = new Response(form)
  return app.inject({
    method: 'POST',
    url: '/api/cutout',
    headers: { 'content-type': encoded.headers.get('content-type')! },
    payload: Buffer.from(await encoded.arrayBuffer()),
  })
}

const png = (bytes: Buffer) => new Blob([new Uint8Array(bytes)], { type: 'image/png' })

describe('POST /api/cutout', () => {
  it('returns a combined cutout and one per person', async () => {
    const image = png(await solidImage(2, 1, RED))
    const first = png(await maskImage(2, 1, [255, 0]))
    const second = png(await maskImage(2, 1, [0, 255]))

    const response = await send({ image, masks: [first, second], edges: 'hard' })

    expect(response.statusCode).toBe(200)
    const body = response.json<{ width: number; height: number; combined: string; people: string[] }>()
    expect([body.width, body.height]).toEqual([2, 1])
    expect(body.people).toHaveLength(2)

    const combined = await readRgba(Buffer.from(body.combined, 'base64'))
    expect(combined.pixel(0, 0)).toEqual([200, 30, 30, 255])
    expect(combined.pixel(1, 0)).toEqual([200, 30, 30, 255])

    const firstPerson = await readRgba(Buffer.from(body.people[0]!, 'base64'))
    expect(firstPerson.pixel(0, 0)[3]).toBe(255)
    expect(firstPerson.pixel(1, 0)[3]).toBe(0)
  })

  it('rejects a request with no image', async () => {
    const response = await send({ masks: [png(await maskImage(1, 1, [255]))], edges: 'soft' })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'The image is missing.' })
  })

  it('rejects a request with no masks', async () => {
    const response = await send({ image: png(await solidImage(1, 1, RED)), edges: 'soft' })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'Select at least one person.' })
  })

  it('rejects an unknown edge style', async () => {
    const response = await send({
      image: png(await solidImage(1, 1, RED)),
      masks: [png(await maskImage(1, 1, [255]))],
      edges: 'fuzzy',
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('Edges must be one of')
  })

  it('rejects an image of an unsupported type', async () => {
    const response = await send({
      image: new Blob(['GIF89a'], { type: 'image/gif' }),
      masks: [png(await maskImage(1, 1, [255]))],
      edges: 'soft',
    })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'The image must be a PNG or JPEG.' })
  })

  it('rejects a mask of the wrong size', async () => {
    const response = await send({
      image: png(await solidImage(2, 2, RED)),
      masks: [png(await maskImage(1, 1, [255]))],
      edges: 'soft',
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('They must match')
  })

  it('rejects a file over the size limit', async () => {
    const response = await send({
      image: new Blob([new Uint8Array(config.maxUploadBytes + 1)], { type: 'image/png' }),
      masks: [png(await maskImage(1, 1, [255]))],
      edges: 'soft',
    })
    expect(response.statusCode).toBe(413)
    expect(response.json()).toEqual({ error: 'A file is larger than the 10 MB limit.' })
  })

  it('rejects more masks than the limit', async () => {
    const mask = png(await maskImage(1, 1, [255]))
    const response = await send({
      image: png(await solidImage(1, 1, RED)),
      masks: new Array<Blob>(config.maxMasks + 1).fill(mask),
      edges: 'soft',
    })
    expect(response.statusCode).toBe(400)
    expect(response.json().error).toContain('At most 20 people')
  })

  it('rejects a request that is not a form', async () => {
    const response = await app.inject({ method: 'POST', url: '/api/cutout', payload: { hello: 'world' } })
    expect(response.statusCode).toBe(400)
  })
})
