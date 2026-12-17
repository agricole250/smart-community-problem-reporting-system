export class HttpError extends Error {
  constructor(status, message, errors = undefined) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.errors = errors;
  }
}

export const badRequest = (message, errors) => new HttpError(422, message, errors);
export const unauthorized = (message = 'Unauthenticated.') => new HttpError(401, message);
export const forbidden = (message = 'You are not authorized to perform this action.') => new HttpError(403, message);
export const notFound = (message = 'Resource not found.') => new HttpError(404, message);
