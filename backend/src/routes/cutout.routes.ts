import type { FastifyInstance } from 'fastify'
import { postCutout } from '../handlers/cutout.handler'

export async function cutoutRoutes(app: FastifyInstance) {
  app.post('/api/cutout', postCutout)
}
