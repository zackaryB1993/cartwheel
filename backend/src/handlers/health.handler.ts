import type { FastifyReply, FastifyRequest } from 'fastify'

/** Confirms the backend is running. The frontend calls this on load. */
export async function getHealth(_request: FastifyRequest, _reply: FastifyReply) {
  return { status: 'ok' as const }
}
