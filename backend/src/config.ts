/**
 * Settings for the backend, read once at startup. Values can be overridden
 * with environment variables; the defaults suit local development.
 */
export const config = {
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 3001),

  /** 10 MB. The frontend checks the same limit before uploading. */
  maxUploadBytes: 10 * 1024 * 1024,

  /** The most people that can be cut out in one request. */
  maxMasks: 20,
} as const
