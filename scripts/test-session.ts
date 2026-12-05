/**
 * Creates a fully signed-in (password + 2FA verified) staff session in the TEST
 * database for automated browser checks, and prints its cookie token.
 * Refuses any database whose name does not end with "_test".
 *
 *   tsx scripts/test-session.ts <role-slug>
 */
import "dotenv/config";

import { createHash, randomBytes } from "node:crypto";

import { PrismaClient } from "../src/generated/prisma/client";
import { createDbAdapter } from "../src/lib/db-config";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set");
if (!decodeURIComponent(new URL(url).pathname.slice(1)).endsWith("_test")) throw new Error("Refusing: not a _test database");

const roleSlug = process.argv[2] ?? "super-admin";
const db = new PrismaClient({ adapter: createDbAdapter({ url, poolSize: 1, allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true" }) });

async function main() {
  const email = `browser-${roleSlug}@it.test`;
  const role = await db.role.findUniqueOrThrow({ where: { slug: roleSlug } });
  const user = await db.user.upsert({
    where: { email },
    create: { email, type: "STAFF", emailVerifiedAt: new Date(), profile: { create: { firstName: "Browser", lastName: roleSlug } } },
    update: {},
  });
  await db.userRole.upsert({ where: { userId_roleId: { userId: user.id, roleId: role.id } }, create: { userId: user.id, roleId: role.id }, update: {} });
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  await db.session.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      userId: user.id,
      expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000),
      twoFactorVerifiedAt: now,
      reauthenticatedAt: now,
    },
  });
  console.log(token);
}

main().finally(() => db.$disconnect());
