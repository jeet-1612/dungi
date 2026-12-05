/**
 * Brings the TEST database up to date: applies migrations (`migrate deploy`,
 * never reset) and runs the idempotent seed. Refuses any database whose name
 * does not end with "_test".
 *
 * Usage: npm run test:db:prepare
 */
import "dotenv/config";

import { execSync } from "node:child_process";

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("TEST_DATABASE_URL is not set in .env");

const databaseName = decodeURIComponent(new URL(testUrl).pathname.slice(1));
if (!databaseName.endsWith("_test")) {
  throw new Error(`Refusing to prepare "${databaseName}": the test database name must end with "_test".`);
}

const env = {
  ...process.env,
  DATABASE_URL: testUrl,
  // The test database gets its own throwaway Super Admin.
  SEED_SUPER_ADMIN_EMAIL: "superadmin@test.local",
  SEED_SUPER_ADMIN_PASSWORD: "test-super-admin-password",
};

console.log(`Preparing test database "${databaseName}"`);
execSync("npx prisma migrate deploy", { stdio: "inherit", env });
execSync("npx prisma db seed", { stdio: "inherit", env });
