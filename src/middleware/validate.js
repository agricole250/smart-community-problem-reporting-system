import { badRequest } from '../lib/http-error.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);

    if (!result.success) {
      const errors = {};

      for (const issue of result.error.issues) {
        const key = issue.path.join('.') || '_';
        errors[key] ??= [];
        errors[key].push(issue.message);
      }

      throw badRequest('The given data was invalid.', errors);
    }

    if (source === 'query') {
      req.validatedQuery = result.data;
    } else {
      req[source] = result.data;
    }
    next();
  };
}
