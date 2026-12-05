/**
 * READ-ONLY database inspection.
 *
 * Verifies the Prisma connection and reports the server configuration and the
 * current structure of the target database. Every statement below is a SELECT
 * or SHOW: this script never writes, alters or deletes anything.
 *
 * Usage: npm run db:inspect
 */
import "dotenv/config";

import { PrismaClient } from "../src/generated/prisma/client";
import { createDbAdapter } from "../src/lib/db-config";

type Row = Record<string, unknown>;

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set in .env");
  process.exit(1);
}

const db = new PrismaClient({
  adapter: createDbAdapter({
    url,
    poolSize: 2,
    allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
  }),
});

const normalize = (rows: Row[]) =>
  rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [key, typeof value === "bigint" ? Number(value) : value]),
    ),
  );

function section(title: string) {
  console.log(`\n=== ${title} ${"=".repeat(Math.max(0, 70 - title.length))}`);
}

async function main() {
  section("Server and session");
  console.table(
    normalize(
      await db.$queryRaw<Row[]>`
        SELECT VERSION() AS version,
               CURRENT_USER() AS current_user_account,
               DATABASE() AS current_database,
               @@character_set_database AS db_charset,
               @@collation_database AS db_collation,
               @@default_storage_engine AS default_engine,
               @@lower_case_table_names AS lower_case_table_names,
               @@time_zone AS time_zone,
               @@transaction_isolation AS isolation`,
    ),
  );

  section("sql_mode");
  const [mode] = await db.$queryRaw<Row[]>`
    SELECT @@GLOBAL.sql_mode AS global_mode, @@SESSION.sql_mode AS session_mode`;
  console.log("server default :", String(mode?.global_mode) || "(empty - not strict)");
  console.log("app connection :", String(mode?.session_mode) || "(empty - not strict)");

  section("Grants for the connected user");
  const grants = await db.$queryRaw<Row[]>`SHOW GRANTS FOR CURRENT_USER()`;
  for (const grant of grants) console.log(Object.values(grant)[0]);

  section("Project databases present");
  console.table(
    normalize(
      await db.$queryRaw<Row[]>`
        SELECT SCHEMA_NAME AS name, DEFAULT_CHARACTER_SET_NAME AS charset, DEFAULT_COLLATION_NAME AS collation
        FROM information_schema.SCHEMATA
        WHERE SCHEMA_NAME IN (DATABASE(), 'ecommerce_shadow', 'ecommerce_test')
        ORDER BY SCHEMA_NAME`,
    ),
  );

  section("Objects in the current database");
  const tables = normalize(
    await db.$queryRaw<Row[]>`
      SELECT TABLE_NAME AS name, TABLE_TYPE AS type, ENGINE AS engine, TABLE_COLLATION AS collation,
             (SELECT COUNT(*) FROM information_schema.STATISTICS s
               WHERE s.TABLE_SCHEMA = t.TABLE_SCHEMA AND s.TABLE_NAME = t.TABLE_NAME AND s.SEQ_IN_INDEX = 1) AS indexes
      FROM information_schema.TABLES t
      WHERE TABLE_SCHEMA = DATABASE()
      ORDER BY TABLE_NAME`,
  );

  if (tables.length === 0) {
    console.log("The database contains no tables or views (it is empty).");
  } else {
    // Exact row counts. Table names come from information_schema, not user input,
    // and are backtick-quoted with any embedded backticks escaped.
    for (const table of tables) {
      if (table.type !== "BASE TABLE") continue;
      const quoted = "`" + String(table.name).replace(/`/g, "``") + "`";
      const [count] = await db.$queryRawUnsafe<Row[]>(`SELECT COUNT(*) AS n FROM ${quoted}`);
      table.rows = Number(count?.n ?? 0);
    }
    console.table(tables);

    section("Foreign keys");
    console.table(
      normalize(
        await db.$queryRaw<Row[]>`
          SELECT TABLE_NAME AS from_table, COLUMN_NAME AS from_column,
                 REFERENCED_TABLE_NAME AS to_table, REFERENCED_COLUMN_NAME AS to_column
          FROM information_schema.KEY_COLUMN_USAGE
          WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
          ORDER BY TABLE_NAME`,
      ),
    );

    section("Routines, triggers and events");
    console.table(
      normalize(
        await db.$queryRaw<Row[]>`
          SELECT 'ROUTINE' AS kind, ROUTINE_NAME AS name FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()
          UNION ALL SELECT 'TRIGGER', TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA = DATABASE()
          UNION ALL SELECT 'EVENT', EVENT_NAME FROM information_schema.EVENTS WHERE EVENT_SCHEMA = DATABASE()`,
      ),
    );
  }

  console.log("\nConnection verified. No changes were made.");
}

main()
  .catch((error: unknown) => {
    console.error("\nInspection failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
