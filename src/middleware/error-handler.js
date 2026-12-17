import { Prisma } from '@prisma/client';
import { HttpError, notFound } from '../lib/http-error.js';

export function routeNotFound(_req, _res, next) {
  next(notFound('Resource not found.'));
}

export function errorHandler(error, _req, res, _next) {
  if (res.headersSent) {
    return;
  }

  if (error instanceof HttpError) {
    return res.status(error.status).json({
      success: false,
      message: error.message,
      ...(error.errors ? { errors: error.errors } : {}),
    });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2025') {
      return res.status(404).json({ success: false, message: 'Resource not found.' });
    }

    if (error.code === 'P2002' || error.code === 'P2003') {
      return res.status(422).json({
        success: false,
        message: 'The given data was invalid.',
        errors: { resource: ['The value conflicts with an existing record or related resource.'] },
      });
    }
  }

  if (error?.name === 'MulterError') {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 422;
    return res.status(status).json({
      success: false,
      message: status === 413 ? 'The uploaded file is too large.' : 'The uploaded file is invalid.',
    });
  }

  console.error(error);
  return res.status(500).json({
    success: false,
    message: 'The request could not be completed.',
  });
}
