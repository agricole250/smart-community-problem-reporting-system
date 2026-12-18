# Smart Community Problem Reporting System

SCRS provides a browser frontend and a versioned REST API for reporting community problems and tracking them through department review and resolution. Citizens can submit and follow reports; authorized staff can manage assignments and status history. This demonstration system does not submit complaints to a government office or replace emergency services.

## Technology

- Node.js 22 or later with Express 5 (JavaScript ES modules)
- Prisma ORM 6 with PostgreSQL hosted by Neon
- Zod request validation, bearer-token authentication, and private image storage
- OpenAPI 3 with Swagger UI and Node's built-in test runner
- React, Vite, and Tailwind CSS 4 browser frontend in `web/`

## Live links

- **System:** [Open the SCRS frontend](https://smart-community-problem-reporting-s-beta.vercel.app/)
- **API source:** [GitHub repository](https://github.com/agricole250/smart-community-problem-reporting-system)
- **API documentation:** [Swagger UI](https://smartcp.vercel.app/api/docs/)

## Local setup

1. Install Node.js 22+ and npm.
2. Copy the example environment file and set `DATABASE_URL` to the Neon connection string provided for this project. Keep the URL private:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Install packages and generate Prisma Client:

   ```powershell
   npm.cmd ci
   npm.cmd run db:generate
   npm.cmd run db:validate
   ```

4. Start the API:

   ```powershell
   npm.cmd start
   ```

   For development with automatic restarts, run `npm.cmd run dev`.

5. In another terminal, start the frontend:

   ```powershell
   Set-Location web
   Copy-Item .env.example .env
   npm.cmd ci
   npm.cmd run dev
   ```

   The frontend uses `http://localhost:8000/api/v1` by default in development. Set `VITE_API_BASE_URL` in `web/.env` to override it.

The default API base is `http://localhost:8000/api/v1`. The unauthenticated health check is `/health`, and interactive Swagger UI is available at [http://localhost:8000/api/docs/](http://localhost:8000/api/docs/). The raw OpenAPI document is served at `/api/v1/openapi.yaml`.

## Existing Neon database

Prisma models map to the existing PostgreSQL tables and preserve their current data. No schema reset, seed, or migration is required to start the API. Do not run `prisma db push`, `prisma migrate reset`, or other schema-changing commands against Neon unless a separately approved schema change explicitly requires it. This project has no seed command.

Report images are stored outside the public webroot under `storage/app/private/report-images` by default. Preserve this directory and its files when moving the application. Configure `STORAGE_PATH` locally; Vercel deployments use a connected private Vercel Blob store.

## Project structure

```text
prisma/                 Prisma schema mapped to existing PostgreSQL tables
src/
  config/               Environment validation
  controllers/          HTTP request handlers
  lib/                  Prisma client and shared response/error helpers
  middleware/           Authentication, authorization, validation, uploads
  routes/               Versioned API routes
  schemas/              Zod request schemas
  serializers/          Stable API response shapes
  services/             Report workflow and private image operations
tests/                  HTTP smoke and regression tests
web/                    React frontend for citizens, staff, and administrators
docs/                   OpenAPI contract and project guidance
storage/app/private/    Private report evidence (kept out of Git)
```

## API capabilities

- Public registration, login, health, and active department/category lookups.
- Administrator management for users, departments, categories, roles, and dashboard summaries.
- Citizens can create, view, update, and archive their submitted reports.
- Department managers and staff see reports actively assigned to their department; authorized roles can assign reports and advance the workflow.
- Assignments, status changes, and notifications are recorded transactionally. Private report images are served only after authorization.
- Protected routes accept `Authorization: Bearer <token>`. Tokens are stored hashed and expire according to `TOKEN_EXPIRATION_MINUTES` (default 1,440).

Allowed status transitions:

```text
submitted    -> under_review | rejected
under_review -> in_progress | rejected
in_progress  -> resolved | rejected
resolved     -> reopened
rejected     -> reopened
reopened     -> under_review | in_progress | rejected
```

## API documentation and testing

- Interactive Swagger UI: `/api/docs/`
- OpenAPI source: [docs/openapi.yaml](docs/openapi.yaml)
- Postman collection: [docs/postman_collection.json](docs/postman_collection.json)
- Run tests: `npm.cmd test`
- Validate Prisma schema: `npm.cmd run db:validate`

The OpenAPI contract and Postman examples use local placeholders. Configure valid credentials locally; never commit `.env`, passwords, bearer tokens, database URLs, or private report images.

## Deployment

Deploy the API and frontend as separate Vercel projects. Add `DATABASE_URL`, connect a private Blob store, and set `REPORT_IMAGE_STORAGE=vercel_blob` through the API project's environment settings; do not upload `.env`. Set `VITE_API_BASE_URL` in the frontend project after the API is deployed. See [docs/deployment.md](docs/deployment.md).

## Assessment material

See [the ERD](docs/erd.md), [assessment evidence map](docs/assessment-mapping.md), and [presentation guide](docs/presentation.md). SCRS is a proof of concept, not a live government integration or emergency-response service.
