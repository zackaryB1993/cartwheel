import { describe, expect, it } from 'vitest'
import { ACCEPTED_LABEL, ACCEPT_ATTRIBUTE, MAX_UPLOAD_BYTES, checkUpload } from './uploads'

const file = (type: string, size = 1000, name = 'sample') => ({ type, size, name })

describe('checkUpload', () => {
  it('accepts PNG and JPEG as images', () => {
    expect(checkUpload(file('image/png'))).toEqual({ ok: true, kind: 'image' })
    expect(checkUpload(file('image/jpeg'))).toEqual({ ok: true, kind: 'image' })
  })

  it('accepts MP4 as video', () => {
    expect(checkUpload(file('video/mp4'))).toEqual({ ok: true, kind: 'video' })
  })

  it('rejects other types and names the file', () => {
    const result = checkUpload(file('image/gif', 1000, 'cat.gif'))
    expect(result).toEqual({
      ok: false,
      error: '"cat.gif" is not a supported file. Use a PNG, JPEG, or MP4.',
    })
  })

  it('rejects a file with no type', () => {
    expect(checkUpload(file('')).ok).toBe(false)
  })

  it('accepts a file exactly at the size limit', () => {
    expect(checkUpload(file('video/mp4', MAX_UPLOAD_BYTES)).ok).toBe(true)
  })

  it('rejects a file one byte over the limit and states both sizes', () => {
    const result = checkUpload(file('video/mp4', MAX_UPLOAD_BYTES + 1, 'big.mp4'))
    expect(result).toEqual({
      ok: false,
      error: '"big.mp4" is 10.0 MB. The limit is 10.0 MB.',
    })
  })
})

describe('accepted type helpers', () => {
  it('builds the file input accept value from the list', () => {
    expect(ACCEPT_ATTRIBUTE).toBe('image/png,image/jpeg,video/mp4')
  })

  it('builds a readable label from the list', () => {
    expect(ACCEPTED_LABEL).toBe('PNG, JPEG, or MP4')
  })
})
