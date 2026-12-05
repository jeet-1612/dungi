/**
 * One-off: adds the store's six top-level categories (approved by the owner).
 * Insert-only and idempotent: existing categories (matched by slug) are left untouched.
 */
import "dotenv/config";

import { PrismaClient } from "../src/generated/prisma/client";
import { createDbAdapter } from "../src/lib/db-config";

const url = process.env.DATABASE_URL!;
const db = new PrismaClient({
  adapter: createDbAdapter({ url, poolSize: 2, allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true" }),
});

const CATEGORIES = [
  { name: "Sarees", slug: "sarees" },
  { name: "Kurtis", slug: "kurtis" },
  { name: "Suits", slug: "suits" },
  { name: "Dresses", slug: "dresses" },
  { name: "Leggings", slug: "leggings" },
  { name: "Bags & Accessories", slug: "bags-and-accessories" },
];

async function main() {
  console.log(`Database: "${decodeURIComponent(new URL(url).pathname.slice(1))}"`);
  for (const [index, category] of CATEGORIES.entries()) {
    const existing = await db.category.findUnique({ where: { slug: category.slug }, select: { id: true } });
    if (existing) {
      console.log(`  exists   ${category.name}`);
      continue;
    }
    await db.$transaction(async (tx) => {
      const created = await tx.category.create({ data: { ...category, sortOrder: index + 1, isActive: true, isFeatured: true }, select: { id: true } });
      await tx.auditLog.create({
        data: {
          actorType: "SYSTEM", actorEmail: "cli:add-store-categories", category: "ADMIN_ACTIVITY",
          action: "category.created", entityType: "category", entityId: created.id, after: { ...category, sortOrder: index + 1 },
        },
      });
    });
    console.log(`  created  ${category.name}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
