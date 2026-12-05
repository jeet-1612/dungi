import "server-only";

import { PrismaClient } from "@/generated/prisma/client";
import { createDbAdapter } from "@/lib/db-config";
import { env } from "@/lib/env";

function createPrismaClient() {
  return new PrismaClient({
    adapter: createDbAdapter({
      url: env.DATABASE_URL,
      poolSize: env.DATABASE_POOL_SIZE,
      allowPublicKeyRetrieval: env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL,
    }),
    log: env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

// Reuse one client across hot reloads in development to avoid exhausting
// MySQL connections. In production each process creates exactly one.
const globalForPrisma = globalThis as unknown as { prisma?: ReturnType<typeof createPrismaClient> };

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
