/**
 * Makes an account a staff member with a role (command-line bootstrap for the
 * store owner; day-to-day staff management happens in the admin panel).
 *
 *   npm run staff:grant -- --email you@example.com --role super-admin           (dry run: shows the plan)
 *   npm run staff:grant -- --email you@example.com --role super-admin --apply   (makes the change)
 *
 * - Existing customer account: converted to STAFF, password kept, signed out everywhere.
 * - No account yet: a STAFF account is created with a one-time temporary password (printed once).
 * - The role is added; existing roles are kept. Every change is written to audit_logs.
 * Staff must set up two-factor authentication at their first admin sign-in.
 */
import "dotenv/config";

import { randomBytes } from "node:crypto";
import { parseArgs } from "node:util";

import { type Algorithm, hash } from "@node-rs/argon2";

import { PrismaClient } from "../src/generated/prisma/client";
import { createDbAdapter } from "../src/lib/db-config";

const { values } = parseArgs({
  options: { email: { type: "string" }, role: { type: "string", default: "super-admin" }, apply: { type: "boolean", default: false } },
});
const rawEmail = values.email?.trim().toLowerCase();
if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) throw new Error("Pass a valid --email");
const email: string = rawEmail;
const roleSlug = values.role!;

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
const db = new PrismaClient({
  adapter: createDbAdapter({ url, poolSize: 2, allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true" }),
});

async function main() {
  const role = await db.role.findUnique({ where: { slug: roleSlug }, select: { id: true, name: true } });
  if (!role) throw new Error(`Role "${roleSlug}" does not exist. Run the seed first.`);

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, type: true, status: true, userRoles: { select: { roleId: true } }, _count: { select: { sessions: true } } },
  });
  const hasRole = user?.userRoles.some((assignment) => assignment.roleId === role.id) ?? false;

  console.log(`Database: "${databaseName}"`);
  if (!user) console.log(`- ${email} does not exist: a STAFF account will be created with a temporary password.`);
  else {
    console.log(`- ${email} exists (type ${user.type}, status ${user.status}).`);
    if (user.type !== "STAFF") console.log(`- It will be converted to STAFF (password kept; ${user._count.sessions} session(s) signed out).`);
    if (user.status !== "ACTIVE") console.log("- Its status is not ACTIVE; activate it in the admin panel first. Nothing will be changed.");
  }
  console.log(hasRole ? `- Already has the ${role.name} role.` : `- The ${role.name} role will be added.`);

  if (user && user.status !== "ACTIVE") return;
  if (user?.type === "STAFF" && hasRole) return console.log("Nothing to do.");
  if (!values.apply) return console.log("\nDry run only. Re-run with --apply to make these changes.");

  let temporaryPassword: string | null = null;
  await db.$transaction(async (tx) => {
    let userId = user?.id;
    if (!userId) {
      temporaryPassword = randomBytes(15).toString("base64url");
      const created = await tx.user.create({
        data: {
          email,
          type: "STAFF",
          passwordHash: await hash(temporaryPassword, { algorithm: 2 as Algorithm /* Argon2id (const enum) */, memoryCost: 19456, timeCost: 2, parallelism: 1 }),
          passwordChangedAt: new Date(),
          emailVerifiedAt: new Date(),
          profile: { create: { firstName: email.split("@")[0]!.slice(0, 100) } },
        },
        select: { id: true },
      });
      userId = created.id;
    } else if (user!.type !== "STAFF") {
      await tx.user.update({ where: { id: userId }, data: { type: "STAFF" } });
      await tx.session.deleteMany({ where: { userId } });
    }
    if (!hasRole) await tx.userRole.create({ data: { userId, roleId: role.id } });
    await tx.auditLog.create({
      data: {
        actorType: "SYSTEM",
        actorEmail: "cli:staff:grant",
        category: "ADMIN_ACTIVITY",
        action: "staff.granted_by_cli",
        entityType: "user",
        entityId: userId,
        before: user ? { type: user.type } : undefined,
        after: { type: "STAFF", roleAdded: roleSlug },
      },
    });
  });

  console.log("\nDone.");
  if (temporaryPassword) console.log(`Temporary password (shown once, change it after signing in): ${temporaryPassword}`);
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
