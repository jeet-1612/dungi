import { randomBytes, randomInt } from "node:crypto";

import { hashPassword } from "@/lib/auth/password";
import { db } from "@/lib/db";

/** All accounts created by integration tests use this domain and are removed afterwards. */
export const TEST_EMAIL_DOMAIN = "it.test";

export function uniqueEmail(prefix = "user"): string {
  return `${prefix}-${randomBytes(5).toString("hex")}@${TEST_EMAIL_DOMAIN}`;
}

/** A fresh client IP per call keeps IP-based rate limits from leaking between tests. */
export function testMeta() {
  return { ipAddress: `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`, userAgent: "vitest" };
}

export const TEST_PASSWORD = "integration-test-pw";

export async function createUser(options: { type?: "CUSTOMER" | "STAFF"; email?: string; password?: string; status?: "ACTIVE" | "SUSPENDED" } = {}) {
  const email = options.email ?? uniqueEmail(options.type === "STAFF" ? "staff" : "customer");
  return db.user.create({
    data: {
      email,
      type: options.type ?? "CUSTOMER",
      status: options.status ?? "ACTIVE",
      passwordHash: await hashPassword(options.password ?? TEST_PASSWORD),
      emailVerifiedAt: new Date(),
      profile: { create: { firstName: "Test" } },
    },
    select: { id: true, email: true },
  });
}

export async function assignRole(userId: string, slug: string) {
  const role = await db.role.findUniqueOrThrow({ where: { slug } });
  await db.userRole.create({ data: { userId, roleId: role.id } });
  return role;
}

/** Reads the token embedded in the most recent queued email's link. */
export async function latestEmailToken(toEmail: string, templateKey: string): Promise<string> {
  const email = await db.emailOutbox.findFirstOrThrow({
    where: { toEmail, templateKey },
    orderBy: { createdAt: "desc" },
  });
  const payload = email.payload as Record<string, string>;
  const link = payload.verifyUrl ?? payload.resetUrl;
  if (!link) throw new Error("Queued email has no link");
  const token = new URL(link).searchParams.get("token");
  if (!token) throw new Error("Link has no token");
  return token;
}

/** Removes everything the integration tests created (test database only). */
export async function cleanupTestData() {
  const suffix = `@${TEST_EMAIL_DOMAIN}`;
  await db.emailOutbox.deleteMany({ where: { toEmail: { endsWith: suffix } } });
  await db.auditLog.deleteMany({ where: { actorEmail: { endsWith: suffix } } });
  await db.user.deleteMany({ where: { email: { endsWith: suffix } } });
  await db.role.deleteMany({ where: { slug: { startsWith: "it-" } } });
  // Catalog fixtures use the "it-" prefix too. Products first (they reference categories),
  // then categories from the deepest level up.
  const products = await db.product.findMany({ where: { slug: { startsWith: "it-" } }, select: { id: true } });
  if (products.length) {
    const productIds = products.map((product) => product.id);
    const inventories = await db.inventory.findMany({ where: { variant: { productId: { in: productIds } } }, select: { id: true } });
    await db.stockMovement.deleteMany({ where: { inventoryId: { in: inventories.map((row) => row.id) } } });
    await db.inventory.deleteMany({ where: { id: { in: inventories.map((row) => row.id) } } });
    await db.product.deleteMany({ where: { id: { in: productIds } } });
  }
  for (let level = 0; level < 4; level++) {
    await db.category.deleteMany({ where: { slug: { startsWith: "it-" }, children: { none: {} } } });
  }
  await db.productAttribute.deleteMany({ where: { slug: { startsWith: "it-" } } });
  await db.warehouse.deleteMany({ where: { code: { startsWith: "IT-" } } });
}

/** Unique "it-" prefixed text for catalog fixtures. */
export function uniqueName(prefix: string): string {
  return `it-${prefix}-${randomBytes(4).toString("hex")}`;
}

export function testActor(user: { id: string; email: string }) {
  return { id: user.id, email: user.email, ipAddress: "10.0.0.1", userAgent: "vitest" };
}
