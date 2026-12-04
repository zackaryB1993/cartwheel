import { afterAll, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app'

const app = buildApp()
afterAll(() => app.close())

describe('GET /api/health', () => {
  it('reports ok', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/health' })
    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ status: 'ok' })
  })
})

describe('unknown routes', () => {
  it('returns 404', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/nope' })
    expect(response.statusCode).toBe(404)
  })
})
