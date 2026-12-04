import { describe, expect, it } from 'vitest'
import { formatBytes, formatTimestamp } from './format'

describe('formatBytes', () => {
  it('uses KB below one megabyte', () => {
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(10)).toBe('1 KB')
  })

  it('uses MB with one decimal from one megabyte up', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB')
    expect(formatBytes(5.5 * 1024 * 1024)).toBe('5.5 MB')
  })
})

describe('formatTimestamp', () => {
  it('formats seconds as minutes, seconds and tenths', () => {
    expect(formatTimestamp(0)).toBe('0:00.0')
    expect(formatTimestamp(3.24)).toBe('0:03.2')
    expect(formatTimestamp(59.99)).toBe('0:59.9')
    expect(formatTimestamp(75.5)).toBe('1:15.5')
  })

  it('treats negative values as zero', () => {
    expect(formatTimestamp(-1)).toBe('0:00.0')
  })
})
