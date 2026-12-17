import { forbidden } from '../lib/http-error.js';

export function authorizeRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role.slug)) {
      throw forbidden();
    }

    next();
  };
}
