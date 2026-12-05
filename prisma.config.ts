// Prisma CLI configuration (migrate, generate, db pull).
// Prisma 7 does not load .env automatically, so dotenv is loaded here.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  // Multi-file schema: every *.prisma file in this folder is one module.
  schema: "prisma/schema",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
    // Dedicated shadow database used only by `prisma migrate dev` to detect drift.
    // Never point this at a database containing real data.
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
