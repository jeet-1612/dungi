/**
 * Runs before every test file. Points the app at the TEST database and refuses
 * to continue if that database is not clearly a disposable test database, so
 * tests can never touch development or production data.
 */
import { config } from "dotenv";

config({ quiet: true });

const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error("TEST_DATABASE_URL is not set in .env");

const databaseName = decodeURIComponent(new URL(testUrl).pathname.slice(1));
if (!databaseName.endsWith("_test")) {
  throw new Error(`Refusing to run tests against "${databaseName}": the test database name must end with "_test".`);
}

process.env.DATABASE_URL = testUrl;
Object.assign(process.env, { NODE_ENV: "test" });
