# Smart Community Problem Reporting System (SCRS)

SCRS is a backend-only, versioned REST API for reporting community problems and tracking them through department review and resolution. It was designed for the Rwanda Polytechnic – Kigali College ITLAD701 API Development practical assessment.

The API lets citizens submit and track reports, automatically routes each report to the department responsible for its category, and lets authorized staff maintain an auditable status history. It is a demonstration system: it does not submit complaints to a real government office or replace emergency services.

## Assessment alignment

| Assessment area | Evidence in this project |
|---|---|
| Problem and requirements | Problem statement, objectives, intended users, and requirements below |
| Relational database | MySQL-compatible Laravel migrations, seed data, foreign keys, indexes, and [ERD](docs/erd.md) |
| REST API and CRUD | Versioned routes under `/api/v1`; CRUD for users, departments, categories, and reports |
| API security | Sanctum bearer tokens, role checks and report policies, validation, password hashing, private file storage, throttling, and environment configuration |
| API documentation | [OpenAPI 3 specification](docs/openapi.yaml) and [Postman collection](docs/postman_collection.json) |
| Deployment | [Free hosting research and deployment guide](docs/deployment.md) |
| Presentation | [Assessment mapping](docs/assessment-mapping.md) and [demonstration guide](docs/presentation.md) |

## Problem, objectives, and users

Community concerns such as potholes, blocked drainage, water leaks, illegal dumping, and broken streetlights are often reported through disconnected channels. Citizens may not know which office is responsible or how to track progress; departments have limited visibility into report history and workload.

SCRS centralizes report intake, routes reports through category-to-department relationships, and records status changes and assignments. Its objectives are to simplify reporting, provide progress visibility, preserve an audit trail, and give administrators operational summaries.

| Role | Main permissions |
|---|---|
| Citizen | Register, submit reports, upload evidence while a report is submitted, view only their own reports, and request reopening |
| Department Manager | View and assign reports in their department; manage report workflow |
| Department Staff | View reports assigned to their department and record workflow status changes |
| Administrator | Manage users, departments, and categories; access all reports, assignments, and dashboard summaries |

Department managers and staff cannot access another department's reports. Roles are seeded as system roles; the API exposes an administrator-only role list rather than allowing clients to invent privilege levels.

## Technology and architecture

- **PHP 8.3+ / Laravel 13** – routing, request validation, dependency injection, and application structure.
- **MySQL 8+ / compatible MariaDB** – relational persistence, migrations, foreign keys, indexes, and transaction support.
- **Laravel Sanctum** – revocable bearer tokens with a 24-hour configured lifetime.
- **Eloquent ORM** – parameterized database operations and relationships.
- **Laravel Form Requests and Policies** – input validation and record-level authorization.
- **Laravel Storage** – uploaded images stored on a private disk and served only after authorization.
- **PHPUnit** – feature tests for authentication, access control, report routing, workflow, and image access.
- **OpenAPI 3 / Postman** – machine-readable API documentation and a repeatable demonstration flow.

The source is separated into controllers, models, migrations, seeders, Form Requests, API resources, middleware, policies, and a report workflow service.

## Requirements

- PHP 8.3 or later with `curl`, `fileinfo`, `mbstring`, `openssl`, `pdo_mysql`, and `zip`.
- Composer 2.
- MySQL 8 or a compatible MariaDB service.
- Git for source control.

For this Windows development machine, PHP 8.4.28 and Composer are available at `C:\xampp\php84\php.exe` and `C:\xampp\php84\composer.phar`. These tools are installed outside this repository and are not committed.

## Local setup (Windows / XAMPP)

1. Start MySQL in XAMPP and create the project database in phpMyAdmin or run:

   ```sql
   CREATE DATABASE smart_community_db
     CHARACTER SET utf8mb4
     COLLATE utf8mb4_unicode_ci;
   ```

2. From the project root, copy `.env.example` to `.env`. Set the local database host, database name, username, and password. Never commit `.env`.

3. Install dependencies, generate the app key, migrate, and seed:

   ```powershell
   $Php = 'C:\xampp\php84\php.exe'
   $Composer = 'C:\xampp\php84\composer.phar'
   & $Php $Composer install
   & $Php artisan key:generate
   & $Php artisan migrate --seed
   ```

   If using a globally installed PHP 8.3+ and Composer, the equivalent commands are `composer install`, `php artisan key:generate`, and `php artisan migrate --seed`.

4. Set a private local `SCRS_DEMO_PASSWORD` in `.env`, then run `php artisan db:seed` again if you want to reset the sample accounts. Demo accounts are created only outside production:

   | Role | Email |
   |---|---|
   | Administrator | `admin@scrs.local` |
   | Department Manager | `manager@scrs.local` |
   | Department Staff | `staff@scrs.local` |
   | Citizen | `citizen@scrs.local` |

   The example password in `.env.example` is for local assessment demonstrations only. Change it before use and never use it in production.

5. Start the API:

   ```powershell
   & $Php artisan serve
   ```

   Local base URL: `http://127.0.0.1:8000/api/v1`. The root URL returns API links; `/api/v1/health` is the unauthenticated health check.

## Database design

The primary tables are `roles`, `users`, `departments`, `categories`, `reports`, `report_assignments`, `report_images`, `status_histories`, and `user_notifications`. Laravel also maintains token, session, cache, queue, and migration support tables.

Important constraints include unique emails, role and department foreign keys, category-to-department foreign keys, report-to-citizen/category foreign keys, assignment and audit foreign keys, indexed status/filter fields, and soft deletion for archived reports. A category cannot be used for a new report unless both it and its responsible department are active. See the [ERD and relationship notes](docs/erd.md).

## Report workflow

1. An administrator maintains departments and active categories.
2. A citizen creates a report with a category, description, and location.
3. The API creates the report, initial status-history entry, and active department assignment in a database transaction.
4. Authorized department users review the report, record progress/remarks, and resolve or reject it.
5. The citizen can see the current status, assignment, images, and status history for their own report.
6. In-app notifications are recorded for assignment and status changes.

Allowed transitions:

```text
submitted   -> under_review | rejected
under_review -> in_progress | rejected
in_progress -> resolved | rejected
resolved    -> reopened
rejected    -> reopened
reopened    -> under_review | in_progress | rejected
```

Only authorized department users or administrators can update workflow status. A citizen may reopen their own resolved/rejected report through the dedicated endpoint and must provide a reason. Rejected and resolved transitions also require remarks. Every transition records the previous and new status, actor, time, and remarks where supplied.

## API usage

- OpenAPI file: [`docs/openapi.yaml`](docs/openapi.yaml)
- Interactive Swagger UI: `http://127.0.0.1:8000/api/docs` when running locally (use your server's port if it differs).
- Postman collection: [`docs/postman_collection.json`](docs/postman_collection.json)
- All API routes are under `/api/v1`.
- Protected routes require `Authorization: Bearer <token>`; public endpoints are registration, login, health, OpenAPI, and active department/category reads.
- Successful responses use `{ "success": true, "message": "...", "data": ... }`. Paginated lists also include `meta`.
- Validation failures return `422` with field-level `errors`; missing/invalid authentication returns `401`; forbidden actions return `403`; missing resources return `404`; throttled requests return `429`.
- Registration and login are limited to five requests per minute per client. Token expiration is configured to 1,440 minutes; logout revokes the current token.

## Security notes

- Passwords use Laravel's hashed password cast and are never returned by API resources.
- The client cannot choose a report owner, report code, initial status, or routed department.
- Role and department checks are enforced server-side; report ownership and department assignment are checked by policy.
- All writes use validation rules; database operations use Eloquent/parameterized queries.
- Images are limited to JPEG, PNG, or WebP up to 5 MB, stored outside the public directory, and downloaded only through an authorized API route.
- `.env`, application keys, database credentials, admin bootstrap secrets, and real access tokens must remain private.
- Production errors should not expose stack traces (`APP_DEBUG=false`). Production database seeding never creates demo accounts.

## Testing and quality checks

Tests use an in-memory SQLite database so they do not modify local MySQL data:

```powershell
& 'C:\xampp\php84\php.exe' artisan test
& 'C:\xampp\php84\php.exe' vendor\bin\pint --test app bootstrap\app.php config\app.php config\sanctum.php database\factories\UserFactory.php database\migrations\0001_01_01_000000_create_roles_and_departments_tables.php database\migrations\0001_01_01_000001_create_users_table.php database\migrations\2026_12_16_000000_create_categories_and_reports_tables.php database\migrations\2026_12_16_000001_create_report_workflow_tables.php database\seeders routes\api.php routes\web.php tests\Feature\Api\V1
```

The schema and seeders have also been run successfully against the local XAMPP MariaDB 10.4 service. See the test sources in `tests/Feature/Api/V1`.

## Deployment and demonstration

InfinityFree currently advertises no-cost PHP 8.4 and MySQL/MariaDB hosting. It is the recommended assessment/demo option because it preserves the PHP/MySQL project stack. Free shared hosting is not a production reliability guarantee; the account's PHP version, database access, document-root controls, and file restrictions must be verified before upload.

Read [docs/deployment.md](docs/deployment.md) before publishing. A live API URL is intentionally not claimed until an account is configured and the health endpoint is verified. For the assessment walkthrough and technical Q&A, see [docs/presentation.md](docs/presentation.md).
