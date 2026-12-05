import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import { ValidationError } from '../src/errors'
import { createCutouts } from '../src/services/cutout.service'
import { maskImage, readRgba, solidImage } from './helpers'

const RED = { r: 200, g: 30, b: 30 }

describe('createCutouts', () => {
  it('keeps pixels inside the mask and makes the rest transparent', async () => {
    const image = await solidImage(2, 2, RED)
    const mask = await maskImage(2, 2, [255, 0, 0, 255])

    const result = await createCutouts({ image, masks: [mask], edges: 'soft' })
    const combined = await readRgba(result.combined)

    expect([result.width, result.height]).toEqual([2, 2])
    expect(combined.pixel(0, 0)).toEqual([200, 30, 30, 255])
    expect(combined.pixel(1, 0)).toEqual([0, 0, 0, 0])
    expect(combined.pixel(0, 1)).toEqual([0, 0, 0, 0])
    expect(combined.pixel(1, 1)).toEqual([200, 30, 30, 255])
  })

  it('keeps in-between values when edges are soft', async () => {
    const image = await solidImage(2, 1, RED)
    const mask = await maskImage(2, 1, [100, 200])

    const result = await createCutouts({ image, masks: [mask], edges: 'soft' })
    const combined = await readRgba(result.combined)

    expect(combined.pixel(0, 0)[3]).toBe(100)
    expect(combined.pixel(1, 0)[3]).toBe(200)
  })

  it('rounds values to fully kept or fully removed when edges are hard', async () => {
    const image = await solidImage(4, 1, RED)
    const mask = await maskImage(4, 1, [100, 127, 128, 200])

    const result = await createCutouts({ image, masks: [mask], edges: 'hard' })
    const combined = await readRgba(result.combined)

    expect([0, 1, 2, 3].map((x) => combined.pixel(x, 0)[3])).toEqual([0, 0, 255, 255])
  })

  it('returns everyone together and each person alone, in order', async () => {
    const image = await solidImage(3, 1, RED)
    const first = await maskImage(3, 1, [255, 0, 0])
    const second = await maskImage(3, 1, [0, 0, 255])

    const result = await createCutouts({ image, masks: [first, second], edges: 'hard' })
    const alphas = async (png: Buffer) => {
      const decoded = await readRgba(png)
      return [0, 1, 2].map((x) => decoded.pixel(x, 0)[3])
    }

    expect(await alphas(result.combined)).toEqual([255, 0, 255])
    expect(result.people).toHaveLength(2)
    expect(await alphas(result.people[0]!)).toEqual([255, 0, 0])
    expect(await alphas(result.people[1]!)).toEqual([0, 0, 255])
  })

  it('uses the stronger value where two masks overlap', async () => {
    const image = await solidImage(1, 1, RED)
    const first = await maskImage(1, 1, [90])
    const second = await maskImage(1, 1, [160])

    const result = await createCutouts({ image, masks: [first, second], edges: 'soft' })

    expect((await readRgba(result.combined)).pixel(0, 0)[3]).toBe(160)
  })

  it('accepts a JPEG image', async () => {
    const image = await solidImage(8, 8, RED, 'jpeg')
    const mask = await maskImage(8, 8, new Array<number>(64).fill(255))

    const result = await createCutouts({ image, masks: [mask], edges: 'hard' })

    expect((await readRgba(result.combined)).pixel(4, 4)[3]).toBe(255)
  })

  it('accepts a mask saved as a colour picture, as a browser canvas does', async () => {
    const image = await solidImage(2, 1, RED)
    const mask = await sharp(Buffer.from([255, 255, 255, 255, 0, 0, 0, 255]), {
      raw: { width: 2, height: 1, channels: 4 },
    })
      .png()
      .toBuffer()

    const result = await createCutouts({ image, masks: [mask], edges: 'soft' })
    const combined = await readRgba(result.combined)

    expect(combined.pixel(0, 0)[3]).toBe(255)
    expect(combined.pixel(1, 0)[3]).toBe(0)
  })

  it('turns a sideways phone photo upright before applying the mask', async () => {
    // Stored 4 wide and 2 tall, with a note (orientation 6) to turn it a
    // quarter turn, so it displays 2 wide and 4 tall.
    const image = await sharp({ create: { width: 4, height: 2, channels: 3, background: RED } })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer()
    const mask = await maskImage(2, 4, new Array<number>(8).fill(255))

    const result = await createCutouts({ image, masks: [mask], edges: 'hard' })

    expect([result.width, result.height]).toEqual([2, 4])
  })

  it('keeps a picture that was already transparent transparent', async () => {
    const image = await sharp({
      create: { width: 1, height: 1, channels: 4, background: { ...RED, alpha: 0 } },
    })
      .png()
      .toBuffer()
    const mask = await maskImage(1, 1, [255])

    const result = await createCutouts({ image, masks: [mask], edges: 'soft' })

    expect((await readRgba(result.combined)).pixel(0, 0)[3]).toBe(0)
  })

  it('rejects a request with no masks', async () => {
    const image = await solidImage(2, 2, RED)
    await expect(createCutouts({ image, masks: [], edges: 'soft' })).rejects.toThrow(ValidationError)
  })

  it('rejects a mask that is a different size from the image', async () => {
    const image = await solidImage(2, 2, RED)
    const mask = await maskImage(3, 2, [0, 0, 0, 0, 0, 0])
    await expect(createCutouts({ image, masks: [mask], edges: 'soft' })).rejects.toThrow(
      'Mask 1 is 3 by 2, but the image is 2 by 2',
    )
  })

  it('rejects a file that is not an image', async () => {
    const mask = await maskImage(2, 2, [0, 0, 0, 0])
    await expect(
      createCutouts({ image: Buffer.from('not an image'), masks: [mask], edges: 'soft' }),
    ).rejects.toThrow('The image could not be read')
  })

  it('rejects a mask that is not an image', async () => {
    const image = await solidImage(2, 2, RED)
    await expect(
      createCutouts({ image, masks: [Buffer.from('nope')], edges: 'soft' }),
    ).rejects.toThrow('Mask 1 could not be read')
  })
})
