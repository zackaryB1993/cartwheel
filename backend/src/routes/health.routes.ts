import type { FastifyInstance } from 'fastify'
import { getHealth } from '../handlers/health.handler'

export async function healthRoutes(app: FastifyInstance) {
  app.get('/api/health', getHealth)
}
