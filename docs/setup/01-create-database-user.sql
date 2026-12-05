-- =============================================================================
-- Local development database setup
-- Run ONCE in MySQL Workbench while connected as root (or another admin).
--
-- What it does:
--   * creates two NEW, empty databases: ecommerce_shadow and ecommerce_test
--   * creates a dedicated application user ecom_app (localhost only)
--   * grants that user privileges on the three project databases only
--
-- What it does NOT do:
--   * it does not touch, alter or drop the existing `e-commerce` database
--   * it grants no global privileges (no access to other databases)
--
-- Before running: replace the password below with a strong password of your
-- own. Prefer letters, digits, - and _ ; otherwise URL-encode it in .env.
-- =============================================================================

-- 1. Disposable databases (IF NOT EXISTS: safe to re-run, never overwrites)
CREATE DATABASE IF NOT EXISTS ecommerce_shadow
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

CREATE DATABASE IF NOT EXISTS ecommerce_test
  CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;

-- 2. Dedicated application user (MySQL 8+/9 default auth: caching_sha2_password)
CREATE USER IF NOT EXISTS 'ecom_app'@'localhost'
  IDENTIFIED BY 'CHANGE_ME_STRONG_PASSWORD';
-- CREATE USER IF NOT EXISTS keeps the OLD password when the user already
-- exists, so set it explicitly. Must match the password in .env.
ALTER USER 'ecom_app'@'localhost'
  IDENTIFIED BY 'CHANGE_ME_STRONG_PASSWORD';

-- 3. Privileges scoped to the project databases only.
--    ALL on these schemas is needed locally because Prisma migrations create,
--    alter and index tables. In production the runtime user gets only
--    SELECT/INSERT/UPDATE/DELETE and a separate user runs migrations.
GRANT ALL PRIVILEGES ON `e-commerce`.*       TO 'ecom_app'@'localhost';
GRANT ALL PRIVILEGES ON `ecommerce_shadow`.* TO 'ecom_app'@'localhost';
GRANT ALL PRIVILEGES ON `ecommerce_test`.*   TO 'ecom_app'@'localhost';

-- 4. Verify
SHOW GRANTS FOR 'ecom_app'@'localhost';
SELECT SCHEMA_NAME, DEFAULT_CHARACTER_SET_NAME, DEFAULT_COLLATION_NAME
FROM information_schema.SCHEMATA
WHERE SCHEMA_NAME IN ('e-commerce', 'ecommerce_shadow', 'ecommerce_test');
