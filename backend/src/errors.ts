/**
 * Errors that services throw on purpose. Each carries the HTTP status it
 * should become, so services stay free of HTTP code and the mapping to a
 * response happens in one place (the error handler in app.ts).
 */
export class AppError extends Error {
  readonly statusCode: number

  constructor(statusCode: number, message: string) {
    super(message)
    this.name = new.target.name
    this.statusCode = statusCode
  }
}

/** The request was understood but its contents are not acceptable. */
export class ValidationError extends AppError {
  constructor(message: string) {
    super(400, message)
  }
}

/** A file in the request is bigger than the upload limit. */
export class TooLargeError extends AppError {
  constructor(message: string) {
    super(413, message)
  }
}
