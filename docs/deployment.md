# Vercel Deployment Guide

The API is deployed on Vercel at `https://smartcp.vercel.app/` and connects to the existing Neon PostgreSQL database. Its health endpoint and Swagger UI have been verified.

The browser frontend lives in `web/` and is deployed as a separate Vercel project from the API.

## Never upload `.env`

Do not upload the local `.env` file or paste its contents into source control. It contains legacy Laravel values as well as local configuration. In Vercel, add only the values the Node API needs through **Project → Settings → Environment Variables**:

| Variable | Required | Value |
|---|---|---|
| `DATABASE_URL` | Yes | The current rotated Neon connection string, with SSL enabled. Set for Production and Preview. |
| `REPORT_IMAGE_STORAGE` | Yes | Set to `vercel_blob` after connecting a **private** Vercel Blob store. |
| `TOKEN_EXPIRATION_MINUTES` | No | Defaults to `1440` (24 hours). |
| `CORS_ORIGIN` | No | Defaults to `*`; set to the exact frontend origin when one is deployed. |

Do not add `APP_KEY`, `DB_HOST`, `DB_PASSWORD`, `APP_URL`, or other Laravel variables. `NODE_ENV` and `PORT` are managed by Vercel. For Preview, use a separate Neon branch/database if you need to isolate test data; otherwise preview calls may access production data.

## Import and deploy

1. Import the GitHub repository into Vercel and select the repository root as the **Root Directory**.
2. Select Node.js 22 or later if Vercel asks for a Node version.
3. In the Vercel project, create or connect a **private** Blob store (Project → Storage → Create Storage → Blob → Private). Connect it to Production and Preview. Vercel supplies `BLOB_STORE_ID` and OIDC credentials to the deployed function.
4. Add `DATABASE_URL` and `REPORT_IMAGE_STORAGE=vercel_blob` in Vercel's secure environment-variable settings. Paste secrets directly into Vercel; never share them in chat or commit them.
5. Deploy. Vercel detects the default Express export from `src/app.js`; `src/index.js` re-exports the same app. The configured build command explicitly generates Prisma Client because `.npmrc` disables install lifecycle scripts, and `vercel.json` includes the OpenAPI YAML file read during app startup. No schema migration, reset, push, or seed command is part of the build.
6. After deployment, verify `/api/v1/health`, `/api/v1/categories`, `/api/v1/openapi.yaml`, and `/api/docs/`.
7. Log in using a valid account and test an authenticated report-image upload and download before sending production traffic.

## Frontend Vercel deployment

The frontend is deployed as the separate Vercel project `smart-community-problem-reporting-system-6zva`, rooted at `web/`. Its production URL is [https://smart-community-problem-reporting-s-beta.vercel.app/](https://smart-community-problem-reporting-s-beta.vercel.app/). The API documentation is [https://smartcp.vercel.app/api/docs/](https://smartcp.vercel.app/api/docs/).

For a fresh deployment, deploy the API first and verify its health endpoint. Then create a second Vercel project from this same GitHub repository:

1. Set **Root Directory** to `web` and the framework preset to **Vite**.
2. The frontend's `web/vercel.json` sets the Vite framework, `npm run build` command, and `dist` output directory.
3. The deployed API base URL is `https://smartcp.vercel.app/api/v1`. The frontend uses this production default; set `VITE_API_BASE_URL` in the frontend project if the API URL changes. Do not include a trailing slash.
4. The Documentation link defaults to the live Swagger UI at `https://smartcp.vercel.app/api/docs/`. Optionally set `VITE_DOCUMENTATION_URL` in the frontend project to your preferred documentation page.
5. Deploy the frontend. Its **System Link** points to the frontend's own domain; **API / GitHub** points to this repository.
6. Copy the frontend's production origin (scheme and hostname only) into the API project's `CORS_ORIGIN` environment variable. If allowing multiple origins, separate them with commas. Redeploy the API after changing its environment variables.
7. Test registration/login, report creation, private image access, role permissions, and logout from the deployed frontend. Keep Neon credentials and Blob tokens only in the API project's secure environment settings.

The frontend does not contain API credentials. `VITE_API_BASE_URL` is a public endpoint, not a secret. Confirm the production API's `CORS_ORIGIN` allows the frontend's Vercel domain; otherwise browser requests will be blocked even if the API is healthy.

## Neon database safety

`prisma/schema.prisma` maps the existing populated Neon schema. Do not run `prisma db push`, migrate, reset, seed, or import commands against Neon as part of deployment. Keep Preview deployments isolated from Production when testing writes.

## Existing report images

Vercel Functions do not provide durable writable local storage. New uploads use the connected private Blob store; private reads and deletes continue to pass through the API's existing authorization checks. Image records keep their existing `image_path` values, so existing local images must be copied to Blob under those same paths before they can be downloaded on Vercel.

The migration script reads existing `report_images` rows and local files, then uploads each file to the private Blob store using the current path as its Blob pathname. It does **not** update or write to Neon:

1. Make sure `storage/app/private/report-images` still contains the original files and that the local `DATABASE_URL` points to the correct Neon database.
2. Connect the private Blob store to the Vercel project and enable the read-write token environment variable for that connection if the local migration command needs it. Never paste the token into chat or source control.
3. Pull the Vercel environment into an ignored local file, then run the uploader:

   ```powershell
   vercel env pull .env.local
   npm.cmd run db:images:to-blob
   ```

   Ensure the migration process can read `BLOB_READ_WRITE_TOKEN` locally. If credentials are only present in Vercel's runtime, run the uploader from an authorized environment with Blob credentials instead. The command uploads image bytes but makes no Neon database changes.
4. Deploy and verify downloads for existing images. Keep the local originals until verification is complete.

Image uploads are capped at 4 MiB to stay below Vercel Functions' request-body limit, including multipart overhead.

## Operational checks

- Use HTTPS and keep the Neon URL in Vercel's encrypted environment variables.
- Review Vercel runtime logs and Neon availability when diagnosing 500 responses.
- Use a separate database or Neon branch for previews.
- Treat screenshots containing passwords, API tokens, database URLs, or keys as credential exposure and rotate those values.
- Do not claim production readiness until the API and private image storage have both been tested on the deployment.
