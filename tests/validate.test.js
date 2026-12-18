import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { validate } from '../src/middleware/validate.js';

test('query validation stores parsed values without assigning to Express 5 req.query', () => {
  const req = {};
  Object.defineProperty(req, 'query', {
    get: () => ({ page: '2' }),
  });
  let nextCalled = false;

  validate(z.object({ page: z.coerce.number().int().default(1) }), 'query')(
    req,
    {},
    () => { nextCalled = true; },
  );

  assert.equal(nextCalled, true);
  assert.deepEqual(req.validatedQuery, { page: 2 });
  assert.deepEqual(req.query, { page: '2' });
});
