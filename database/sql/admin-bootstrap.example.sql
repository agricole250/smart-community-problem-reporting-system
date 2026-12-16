-- Replace both placeholders before importing this statement into phpMyAdmin.
-- Generate a bcrypt hash for a strong, unique password; never store the
-- plaintext password in this file or commit a filled-in version.
INSERT INTO `users` (
    `full_name`,
    `email`,
    `password`,
    `role_id`,
    `is_active`,
    `created_at`,
    `updated_at`
)
SELECT
    'System Administrator',
    'YOUR_ADMIN_EMAIL',
    'PASTE_BCRYPT_PASSWORD_HASH_HERE',
    `roles`.`id`,
    1,
    UTC_TIMESTAMP(),
    UTC_TIMESTAMP()
FROM `roles`
WHERE `roles`.`slug` = 'administrator'
  AND NOT EXISTS (
      SELECT 1
      FROM `users`
      WHERE `users`.`email` = 'YOUR_ADMIN_EMAIL'
  );
