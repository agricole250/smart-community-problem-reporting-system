# Assessment Presentation and API Demonstration

## Suggested 8–10 minute sequence

1. **Problem and scope (1 min):** Explain that citizens may not know which department handles a pothole, blocked drain, leak, or waste issue and may lack progress visibility. SCRS is a backend API proof of concept, not a government integration or emergency service.
2. **Objectives and users (1 min):** Introduce citizens, department staff/managers, and administrators; explain role-specific access.
3. **Technology and architecture (1 min):** Node.js 22+, Express 5, JavaScript ES modules, Prisma, PostgreSQL on Neon, Zod validation, role/ownership authorization, private storage, and OpenAPI. Point to [the ERD](erd.md).
4. **Database and routing (1 min):** Show `categories.department_id`, the report's category, and the active assignment. Explain that report creation, initial history, and assignment use a transaction.
5. **Citizen API flow (2 min):**
   - `GET /api/v1/health`
   - `GET /api/v1/categories`
   - `POST /api/v1/auth/login` as `citizen@scrs.local`
   - `POST /api/v1/reports` with a category, description, and location
   - `GET /api/v1/my-reports` and `GET /api/v1/reports/{report}`
6. **Department workflow (2 min):**
   - Log in as `staff@scrs.local` or `manager@scrs.local`.
   - `GET /api/v1/department/reports`
   - Move the report through `under_review`, `in_progress`, then `resolved`; include remarks for resolution.
   - Show status history and the citizen's in-app notification.
7. **Administration and access control (1 min):** Log in as `admin@scrs.local`, show user/department/category management and dashboard summaries. Demonstrate that a citizen gets `403` for an admin operation and cannot read another citizen's report.
8. **Testing and deployment (1 min):** Report the latest test command/result and, if deployment has been completed, call the public `/api/v1/health` endpoint.

The sample accounts are seeded only in local/testing environments. Set a private `SCRS_DEMO_PASSWORD` in `.env`; do not use sample accounts or the example password on a public deployment.

## Postman preparation

1. Import `docs/postman_collection.json`.
2. Set `baseUrl` to `http://127.0.0.1:8000/api/v1` or the verified deployed `/api/v1` URL.
3. Run **Health**, then **Login – Citizen**. The collection saves the returned token to `token`.
4. Run **Create report**; its test script saves `data.id` as `reportId`.
5. Run **My reports** and **Get report**.
6. Log in using the manager/staff account to change status. Login overwrites the collection's `token`; use the administrator account for dashboard and CRUD operations.
7. Restore the citizen token before showing the citizen's reopen/notification flow.

## Swagger UI presentation

1. Start the Node.js API with `npm start` and open `/api/docs/` on the same host and port.
2. Expand `GET /health` and `GET /categories`, select **Try it out**, then **Execute**.
3. Run **Login - citizen**. Swagger automatically authorizes the returned token for protected requests in the current page session.
4. Run **POST /auth/logout** to revoke the current login token, then try **GET /auth/profile** to confirm the token is no longer accepted.
5. The UI loads the OpenAPI definition from the same origin, so it avoids Swagger Editor's cross-origin requests. Its pinned Swagger UI assets load from jsDelivr and require internet access.

## Technical questions to prepare for

**Why use a relational database?**  
Users, roles, departments, categories, reports, assignments, and audit records have explicit relationships. Foreign keys protect integrity and indexes support common report filters.

**How is automatic assignment performed?**  
The API reads the active category's department and writes an active assignment together with the report and initial status-history record inside a transaction.

**How are users authenticated and authorized?**  
The API issues opaque, revocable bearer tokens and stores their hashes. Role middleware controls broad capabilities; report authorization additionally checks ownership and active department assignment.

**How are passwords and secrets protected?**  
Passwords are hashed with bcrypt. Tokens are revocable and expire after 24 hours by default. `.env` holds application/database secrets and is excluded from Git. Production errors do not expose stack traces.

**How are images protected?**  
The API validates image MIME/extension and size, stores files outside the public directory, and serves them through a route that authorizes access to the report.

**How is SQL injection prevented?**  
Database reads and writes use Prisma's parameterized operations; raw SQL is limited to the parameterized row lock used during status transitions.

**What happens when an invalid status is requested?**  
The workflow service checks the allowed transition while holding a database transaction/row lock. Invalid transitions return `422` and do not write history or change the report.

**What is outside the project scope?**  
There is no web/mobile client, real department integration, real email delivery, or emergency-response function. The API is a demonstrable backend prototype.
