# Project instructions

- This repository is a Node.js 22+ Express 5 API using JavaScript ES modules, Prisma, and the existing Neon PostgreSQL database.
- Install locked dependencies with `npm ci`; validate changes with `npm test` and `npm run db:validate`.
- `prisma/schema.prisma` maps the existing database. Never run schema push, reset, seeding, or migration commands against Neon unless separately authorized.
- Keep `.env`, credentials, bearer tokens, and private report-image files out of source control.
- Preserve `storage/app/private/report-images` when changing storage or deployment behavior.
- Keep API paths and response shapes consistent with `docs/openapi.yaml`.
