import { describe, expect, it, vi } from 'vitest'
import { encodeFrame } from './encode'

const blobOf = (size: number, type: string) => new Blob([new Uint8Array(size)], { type })

describe('encodeFrame', () => {
  it('uses PNG when it fits under the limit', async () => {
    const encode = vi.fn(async (type: string) => blobOf(50, type))
    const result = await encodeFrame(encode, 100)
    expect(result.type).toBe('image/png')
    expect(encode).toHaveBeenCalledTimes(1)
  })

  it('falls back to JPEG when the PNG is too big', async () => {
    const encode = vi.fn(async (type: string) => blobOf(type === 'image/png' ? 150 : 40, type))
    const result = await encodeFrame(encode, 100)
    expect(result.type).toBe('image/jpeg')
    expect(encode).toHaveBeenLastCalledWith('image/jpeg', 0.92)
  })

  it('fails with a clear message when even the JPEG is too big', async () => {
    const encode = async (type: string) => blobOf(150, type)
    await expect(encodeFrame(encode, 100)).rejects.toThrow('Try a lower resolution video')
  })
})
