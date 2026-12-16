# Free Hosting Research and Deployment Guide

## Recommendation: InfinityFree for the assessment demo

The project plan specifies Laravel/PHP and MySQL. InfinityFree's current official homepage advertises free PHP 8.4, MySQL 8.0/MariaDB 11.4, HTTPS certificates, and FTP/file-manager uploads with no credit card requirement. This makes it the closest no-cost match for the assessment stack.

Sources checked:

- [InfinityFree official hosting page](https://www.infinityfree.com/) — current advertised PHP/MySQL support and free hosting offer.
- [InfinityFree Terms of Service](https://www.infinityfree.com/terms/) — terms may change; review them before creating an account.
- [Laravel 13 deployment documentation](https://laravel.com/docs/13.x/deployment) — PHP 8.3 minimum and production hardening.

This is a free shared-hosting recommendation for a student demonstration, not a guarantee of production-grade availability. Free provider limits and policies can change. Before uploading, confirm in the account that PHP is at least 8.3, the database is reachable from the PHP application, and there is a safe way to keep the Laravel application files outside the public document root.

Render is a fallback if the selected shared host cannot run Laravel securely. Its free web services sleep after inactivity and have ephemeral local filesystems; Render's free Postgres database currently expires after 30 days. It does not provide free managed MySQL, so it would change the project's database and require a Laravel deployment configuration. See [Render free service limits](https://render.com/docs/free).

## Do not publish until these prerequisites are met

- The hosting account is created and you can access its control panel and FTP/File Manager.
- A site/subdomain and HTTPS certificate are active.
- The production PHP version and required extensions are confirmed.
- A MySQL/MariaDB database and credentials are available.
- The Laravel application root can be kept outside the public document root, or the host's supported Laravel deployment method provides equivalent protection.
- The chosen deployment method can execute Laravel migrations/seeding, or you have prepared an approved schema import for the remote database.

Never put `.env`, `vendor`, `storage`, `bootstrap`, or other framework source under an unprotected public document root. If the account does not allow the protected layout below, stop and choose a host/configuration that can keep the application root private rather than exposing the project.

## Production environment

Create a new production `.env` on the host. Do not upload the development `.env` or commit any production values. Set:

```dotenv
APP_NAME="Smart Community Problem Reporting System"
APP_ENV=production
APP_DEBUG=false
APP_URL=https://YOUR_HOSTED_DOMAIN
APP_KEY=base64:GENERATE_A_UNIQUE_KEY

DB_CONNECTION=mysql
DB_HOST=HOST_FROM_PROVIDER
DB_PORT=3306
DB_DATABASE=DATABASE_FROM_PROVIDER
DB_USERNAME=USERNAME_FROM_PROVIDER
DB_PASSWORD=PRIVATE_DATABASE_PASSWORD

SESSION_DRIVER=file
CACHE_STORE=file
QUEUE_CONNECTION=sync
FILESYSTEM_DISK=local
SANCTUM_EXPIRATION=1440
```

Generate a unique `APP_KEY` with `php artisan key:generate` in the production environment or another secure local environment; preserve that key across deploys. Do not paste credentials into GitHub, screenshots, Postman examples, or assessment documents.

## Deployment procedure

1. **Create and verify the host account.** Choose the free PHP/MySQL service, create a domain/subdomain, enable HTTPS, and create a database. Record the provider's exact MySQL hostname and database username; shared hosts often prefix names.
2. **Check the hosting layout.** Prefer a private app directory next to (not inside) the public webroot:

   ```text
   account-root/
     scrs_app/       # Laravel source, vendor, .env, storage, bootstrap
     htdocs/         # only files from the Laravel public/ directory
   ```

   The webroot's `index.php` must bootstrap `../scrs_app/vendor/autoload.php` and `../scrs_app/bootstrap/app.php`. Use `deploy/infinityfree/index.php` as the front controller and copy `deploy/infinityfree/private-app.htaccess` into `scrs_app/` as `.htaccess`. Copy only the other static files and `.htaccess` from the Laravel `public/` folder into the webroot. Do not copy the repository root into `htdocs`.
3. **Prepare the release locally.** On a machine with PHP 8.3+ and Composer, run `composer install --no-dev --optimize-autoloader`. Upload the Laravel source, installed `vendor/`, and writable `storage/`/`bootstrap/cache` directories to the private app directory. Do not upload `.env`, tests, `.git`, or local database files.
4. **Configure environment variables.** Create the production `.env` in the private app directory. Set `APP_DEBUG=false`, provider database values, unique key, `APP_URL`, and private file storage. Ensure `storage` and `bootstrap/cache` are writable by PHP.
5. **Create schema and base data.** If the host supports CLI execution, run `php artisan migrate --force` and `php artisan db:seed --force` from the private app root. To bootstrap a production administrator using the seeder, temporarily set both `SCRS_ADMIN_EMAIL` and a strong `SCRS_ADMIN_PASSWORD` in the private environment before the first production seed. The production seeder creates no demo accounts and never overwrites an existing administrator; remove the bootstrap password from the environment after it succeeds.
6. **If CLI is unavailable, use the reviewed SQL fallback.** Import `database/sql/mysql-schema-seed.sql` through phpMyAdmin into a newly created, empty project database. It creates the migration-compatible schema and base role/department/category rows; it does not include users, reports, passwords, or demo accounts. The file contains `DROP TABLE IF EXISTS` statements, so never import it into a database with data you need to keep. It records the migration state, so do not rerun these migrations against the same freshly imported schema. Create the first administrator only through the private production seeder or by carefully adapting `database/sql/admin-bootstrap.example.sql` in phpMyAdmin with a unique email and a bcrypt hash generated locally. Never upload a filled template or a plaintext password.
7. **Verify the live service.** Open `https://YOUR_HOSTED_DOMAIN/api/v1/health` and expect HTTP `200` with `"status":"ok"`. Then test public categories, login, an authenticated profile call, a report workflow, and a forbidden role action using Postman. Check logs for errors; never expose debug output publicly.
8. **Record the actual URL and evidence.** Only after those checks pass, update the README and assessment presentation with the real base URL and a redacted response screenshot/capture.

## GitHub and account safety

Create a private repository if the lecturer does not require public visibility. Never upload `.env`, database dumps containing personal data, production secrets, tokens, or real report images. The included `.gitignore` excludes environment files, dependencies, and runtime storage. Use GitHub's browser login or VS Code's sign-in flow; do not send passwords, personal access tokens, or recovery codes in chat.

## Deployment status

The Laravel application and MySQL-compatible migrations are prepared and validated locally. A public account/domain has not yet been created or authorized in this session, so no live URL is claimed. Complete the provider account steps and use the checks above before representing deployment as complete.
