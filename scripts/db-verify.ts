/**
 * READ-ONLY schema verification.
 *
 * Compares the tables declared in prisma/schema/*.prisma (@@map names) with
 * the live database and checks engine, foreign keys and CHECK constraints.
 * Exits non-zero if anything is missing or unexpected.
 *
 * Usage: npm run db:verify
 */
import "dotenv/config";

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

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

function expectedTablesByModule(): Map<string, string[]> {
  const dir = join(process.cwd(), "prisma", "schema");
  const result = new Map<string, string[]>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".prisma")).sort()) {
    const names = [...readFileSync(join(dir, file), "utf8").matchAll(/@@map\("([^"]+)"\)/g)].map((m) => m[1]);
    if (names.length) result.set(file.replace(".prisma", ""), names);
  }
  return result;
}

async function main() {
  const byModule = expectedTablesByModule();
  const expected = new Set([...byModule.values()].flat());

  const live = (await db.$queryRaw<Row[]>`
    SELECT TABLE_NAME AS name, ENGINE AS engine
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'`).map((r) => ({
    name: String(r.name),
    engine: String(r.engine),
  }));
  const liveNames = new Set(live.map((t) => t.name));

  const missing = [...expected].filter((t) => !liveNames.has(t));
  const unexpected = [...liveNames].filter((t) => !expected.has(t) && t !== "_prisma_migrations");
  const nonInnoDb = live.filter((t) => t.engine !== "InnoDB").map((t) => `${t.name} (${t.engine})`);

  const [fk] = await db.$queryRaw<Row[]>`
    SELECT COUNT(*) AS n FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`;
  const [checks] = await db.$queryRaw<Row[]>`
    SELECT COUNT(*) AS n FROM information_schema.CHECK_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE()`;
  const [indexes] = await db.$queryRaw<Row[]>`
    SELECT COUNT(DISTINCT TABLE_NAME, INDEX_NAME) AS n FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE()`;
  const migrations = await db.$queryRaw<Row[]>`
    SELECT migration_name, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY started_at`;

  console.log("\nTables by module:");
  for (const [module, tables] of byModule) {
    const ok = tables.every((t) => liveNames.has(t));
    console.log(`  ${ok ? "OK " : "ERR"} ${module.padEnd(11)} (${tables.length}) ${tables.join(", ")}`);
  }

  console.log(`\nExpected tables : ${expected.size}`);
  console.log(`Live tables     : ${live.length} (including _prisma_migrations)`);
  console.log(`Missing         : ${missing.length ? missing.join(", ") : "none"}`);
  console.log(`Unexpected      : ${unexpected.length ? unexpected.join(", ") : "none"}`);
  console.log(`Non-InnoDB      : ${nonInnoDb.length ? nonInnoDb.join(", ") : "none"}`);
  console.log(`Foreign keys    : ${Number(fk?.n)}`);
  console.log(`CHECK constraints: ${Number(checks?.n)}`);
  console.log(`Indexes (incl. PK): ${Number(indexes?.n)}`);
  console.log("Migrations:");
  for (const m of migrations) {
    const state = m.rolled_back_at ? "ROLLED BACK" : m.finished_at ? "applied" : "INCOMPLETE";
    console.log(`  ${String(m.migration_name)}: ${state}`);
  }

  if (missing.length || unexpected.length || nonInnoDb.length) {
    process.exitCode = 1;
    console.log("\nVerification FAILED.");
  } else {
    console.log("\nVerification passed. No changes were made.");
  }
}

main()
  .catch((error: unknown) => {
    console.error("\nVerification failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
