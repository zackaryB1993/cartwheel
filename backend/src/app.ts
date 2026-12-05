import multipart from '@fastify/multipart'
import Fastify, { type FastifyInstance } from 'fastify'
import { config } from './config'
import { AppError } from './errors'
import { cutoutRoutes } from './routes/cutout.routes'
import { healthRoutes } from './routes/health.routes'

/**
 * Builds the app without starting it, so tests can send requests to it
 * directly and server.ts can listen on a port.
 */
export function buildApp(options: { logger?: boolean } = {}): FastifyInstance {
  const app = Fastify({ logger: options.logger ?? false })

  // The one place where errors become HTTP responses.
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({ error: error.message })
    }

    // Errors raised by Fastify itself (bad JSON, payload too large) carry a
    // 4xx status and a message that is safe to show.
    const statusCode = (error as { statusCode?: number }).statusCode
    if (statusCode && statusCode >= 400 && statusCode < 500) {
      return reply.status(statusCode).send({ error: (error as Error).message })
    }

    request.log.error(error)
    return reply.status(500).send({ error: 'Something went wrong on the server.' })
  })

  // File uploads arrive as multipart forms. The limits stop a request from
  // sending files that are too big or too many.
  app.register(multipart, {
    limits: { fileSize: config.maxUploadBytes, files: config.maxMasks + 1 },
  })

  app.register(healthRoutes)
  app.register(cutoutRoutes)

  return app
}
