# SCRS Development Notes

The project is a JavaScript ES-module API built with Express 5, Prisma 6, and Neon PostgreSQL.

- Use the existing `src/config`, `src/controllers`, `src/lib`, `src/middleware`, `src/routes`, `src/schemas`, `src/serializers`, and `src/services` boundaries.
- Preserve API compatibility with `docs/openapi.yaml` and focused tests in `tests/`.
- Validate request bodies and query strings with the existing Zod schemas.
- Do not alter the populated Neon schema or data without explicit authorization.
- Keep secrets in the ignored local `.env`; keep private report images under the configured private storage path.
