# Node.js Deployment Guide

The API runs on Node.js and connects to the existing Neon PostgreSQL database. No hosting account or live application URL has been configured or verified in this project.

## Requirements

- Node.js 22 or later.
- A host that supports Express applications and outbound TLS connections to Neon.
- A secret/environment-variable manager for the database connection string.
- Private persistent storage for report evidence, or an explicitly configured compatible private storage service.

Do not use PHP-only shared hosting for this application.

## Environment

Configure these values in the hosting provider; do not upload the local `.env`:

```dotenv
NODE_ENV=production
PORT=8000
DATABASE_URL=postgresql://USERNAME:PASSWORD@YOUR_NEON_HOST/neondb?sslmode=require
TOKEN_EXPIRATION_MINUTES=1440
STORAGE_PATH=/path/to/private/persistent/storage
CORS_ORIGIN=https://YOUR_FRONTEND_ORIGIN
```

Use the provider's current Neon connection string, including its required TLS options. Never place credentials in source control, API documentation, screenshots, or deployment logs. Restrict `CORS_ORIGIN` to the actual frontend origin when a frontend is deployed.

## Build and start

1. Configure the environment variables and a private persistent volume for `STORAGE_PATH`.
2. Deploy the repository with Node.js 22 or later.
3. Install locked dependencies and generate Prisma Client:

   ```sh
   npm ci
   npm run db:generate
   ```

4. Start the service with `npm start`; the host-provided `PORT` is used.
5. Verify `/api/v1/health`, `/api/v1/categories`, `/api/v1/openapi.yaml`, and `/api/docs/` over HTTPS.
6. Exercise login and authenticated endpoints with a valid test account before declaring deployment complete.

## Database and files

`prisma/schema.prisma` maps the existing PostgreSQL tables. The deployed database already contains project records; do not run `prisma db push`, migrations, reset, seeding, or import commands as part of routine deployment. A future schema modification must be planned separately, reviewed for compatibility, and backed up before applying it.

Report evidence is private and is not served as static public content. Preserve existing files from `storage/app/private/report-images` when moving the service. If the host's local disk is ephemeral, configure private persistent storage before enabling image uploads. Keep the volume inaccessible to direct public requests.

## Operational checks

- Keep `NODE_ENV=production` and review provider logs for startup/database errors.
- Use HTTPS for clients and protect environment variables and backups.
- Monitor the health endpoint and Neon connectivity.
- Confirm token expiration and CORS values match the deployment requirements.
- Do not publish a live API URL until the deployed health endpoint and a complete authenticated workflow have been verified.
