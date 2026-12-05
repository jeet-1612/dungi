/**
 * Idempotent, additive seed. Safe to run repeatedly (also on deploy).
 *
 *  - permissions:      upserted from the code registry (src/lib/rbac/permissions.ts)
 *  - default roles:    created only if missing; existing role permissions are NEVER
 *                      overwritten (they are managed in the admin UI). The Super Admin
 *                      role is topped up with any newly added permission.
 *  - first Super Admin: created only when no Super Admin exists, from
 *                      SEED_SUPER_ADMIN_EMAIL / SEED_SUPER_ADMIN_PASSWORD
 *  - email templates:  created only if missing (admin edits are preserved)
 *
 * Nothing is deleted or updated outside the rules above.
 */
import "dotenv/config";

import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";
import { createDbAdapter } from "../src/lib/db-config";
import { ALL_PERMISSION_KEYS, DEFAULT_ROLES, PERMISSIONS, SUPER_ADMIN_ROLE_SLUG } from "../src/lib/rbac/permissions";
import { INDIA, INDIAN_STATES } from "./data/india";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

const db = new PrismaClient({
  adapter: createDbAdapter({
    url,
    poolSize: 2,
    allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true",
  }),
});

const BRAND = { wine: "#650d32", gold: "#bd9145", ink: "#2b1d23", muted: "#76666c", bg: "#f7f4f3" };

function emailLayout(title: string, body: string, buttonLabel: string, buttonVar: string, footnote: string) {
  return `<!doctype html>
<html><body style="margin:0;background:${BRAND.bg};font-family:Arial,Helvetica,sans-serif;color:${BRAND.ink}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #ead9d7;border-radius:10px">
<tr><td style="background:${BRAND.wine};border-radius:10px 10px 0 0;padding:18px 24px;color:#f7dfa9;font-size:13px;letter-spacing:3px;font-weight:bold">SHREE COLLECTION</td></tr>
<tr><td style="padding:28px 24px">
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:22px;color:${BRAND.wine}">${title}</h1>
<p style="margin:0 0 22px;font-size:14px;line-height:1.6">${body}</p>
<p style="margin:0 0 22px"><a href="{{${buttonVar}}}" style="display:inline-block;background:${BRAND.wine};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:6px;font-size:14px;font-weight:bold">${buttonLabel}</a></p>
<p style="margin:0;font-size:12px;line-height:1.6;color:${BRAND.muted}">${footnote}<br>If the button does not work, copy this link into your browser:<br><span style="color:${BRAND.wine};word-break:break-all">{{${buttonVar}}}</span></p>
</td></tr>
<tr><td style="border-top:1px solid #ead9d7;padding:14px 24px;font-size:11px;color:${BRAND.muted}">SHREE COLLECTION &middot; Owned by DUNGI.IN</td></tr>
</table></td></tr></table></body></html>`;
}

const EMAIL_TEMPLATES = [
  {
    key: "auth.verify_email",
    name: "Verify email address",
    subject: "Verify your email for SHREE COLLECTION",
    htmlBody: emailLayout(
      "Verify your email",
      "Hi {{firstName}}, thank you for creating your SHREE COLLECTION account. Please confirm that this is your email address.",
      "Verify my email",
      "verifyUrl",
      "This link expires in 24 hours. If you did not create an account, you can ignore this email.",
    ),
    textBody:
      "Hi {{firstName}},\n\nPlease verify your email for SHREE COLLECTION:\n{{verifyUrl}}\n\nThis link expires in 24 hours. If you did not create an account, ignore this email.",
    variables: { firstName: "Customer first name", verifyUrl: "One-time verification link" },
  },
  {
    key: "auth.password_reset",
    name: "Password reset",
    subject: "Reset your SHREE COLLECTION password",
    htmlBody: emailLayout(
      "Reset your password",
      "Hi {{firstName}}, we received a request to reset your password. Choose a new password using the button below.",
      "Choose a new password",
      "resetUrl",
      "This link expires in 1 hour and can be used once. If you did not ask for this, ignore this email: your password stays the same.",
    ),
    textBody:
      "Hi {{firstName}},\n\nReset your SHREE COLLECTION password:\n{{resetUrl}}\n\nThis link expires in 1 hour. If you did not ask for this, ignore this email.",
    variables: { firstName: "Account first name", resetUrl: "One-time reset link (1 hour)" },
  },
];

async function seedPermissions() {
  for (const key of ALL_PERMISSION_KEYS) {
    const definition = PERMISSIONS[key];
    const isSensitive = "sensitive" in definition && definition.sensitive === true;
    await db.permission.upsert({
      where: { key },
      create: { key, module: definition.module, description: definition.description, isSensitive },
      update: { module: definition.module, description: definition.description, isSensitive },
    });
  }
  const stale = await db.permission.findMany({ where: { key: { notIn: ALL_PERMISSION_KEYS } }, select: { key: true } });
  if (stale.length) {
    console.warn(`  ! ${stale.length} permission(s) in the database are no longer in code and grant nothing: ${stale.map((p) => p.key).join(", ")}`);
  }
  console.log(`  permissions: ${ALL_PERMISSION_KEYS.length} in sync`);
}

async function seedRoles() {
  const permissionIdByKey = new Map((await db.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]));
  let created = 0;
  for (const definition of DEFAULT_ROLES) {
    const existing = await db.role.findUnique({ where: { slug: definition.slug }, select: { id: true } });
    if (existing) continue;
    const keys = definition.permissions === "all" ? ALL_PERMISSION_KEYS : definition.permissions;
    await db.role.create({
      data: {
        slug: definition.slug,
        name: definition.name,
        description: definition.description,
        isSystem: true,
        rolePermissions: { create: keys.map((key) => ({ permissionId: permissionIdByKey.get(key)! })) },
      },
    });
    created++;
  }

  // The Super Admin role always holds every permission (new ones included).
  const superAdmin = await db.role.findUniqueOrThrow({ where: { slug: SUPER_ADMIN_ROLE_SLUG }, select: { id: true } });
  const result = await db.rolePermission.createMany({
    data: [...permissionIdByKey.values()].map((permissionId) => ({ roleId: superAdmin.id, permissionId })),
    skipDuplicates: true,
  });
  console.log(`  roles: ${created} created, ${DEFAULT_ROLES.length - created} already existed (left unchanged); super admin +${result.count} permission(s)`);
}

async function seedSuperAdmin() {
  const existing = await db.userRole.count({ where: { role: { slug: SUPER_ADMIN_ROLE_SLUG } } });
  if (existing > 0) {
    console.log(`  super admin: ${existing} already exist(s), nothing created`);
    return;
  }

  const email = process.env.SEED_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD;
  if (!email || !/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error("Set a valid SEED_SUPER_ADMIN_EMAIL in .env");
  if (!password || password.length < 12 || password.startsWith("CHANGE_ME")) {
    throw new Error("Set SEED_SUPER_ADMIN_PASSWORD in .env (at least 12 characters)");
  }
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    throw new Error(`A user with ${email} already exists; refusing to modify it. Choose another SEED_SUPER_ADMIN_EMAIL.`);
  }

  const role = await db.role.findUniqueOrThrow({ where: { slug: SUPER_ADMIN_ROLE_SLUG }, select: { id: true } });
  const user = await db.user.create({
    data: {
      email,
      passwordHash: await hashPassword(password),
      type: "STAFF",
      emailVerifiedAt: new Date(),
      passwordChangedAt: new Date(),
      profile: { create: { firstName: "Super", lastName: "Admin" } },
      userRoles: { create: { roleId: role.id } },
    },
    select: { id: true },
  });
  await db.auditLog.create({
    data: {
      actorType: "SYSTEM", category: "SECURITY", action: "staff.super_admin_seeded",
      entityType: "user", entityId: user.id, actorEmail: email, description: "Initial Super Admin created by seed",
    },
  });
  console.log(`  super admin: created ${email} (2FA setup is required at first sign-in)`);
}

async function seedEmailTemplates() {
  let created = 0;
  for (const template of EMAIL_TEMPLATES) {
    const exists = await db.emailTemplate.findUnique({ where: { key: template.key }, select: { id: true } });
    if (exists) continue;
    await db.emailTemplate.create({ data: template });
    created++;
  }
  console.log(`  email templates: ${created} created, ${EMAIL_TEMPLATES.length - created} already existed (left unchanged)`);
}

/** India + states/UTs with GST codes (reference data). Inserts missing rows only. */
async function seedGeography() {
  const country = await db.country.findUnique({ where: { code: INDIA.code }, select: { code: true } });
  if (!country) await db.country.create({ data: INDIA });
  let created = 0;
  for (const state of INDIAN_STATES) {
    const exists = await db.state.findUnique({ where: { countryCode_code: { countryCode: INDIA.code, code: state.code } }, select: { id: true } });
    if (exists) continue;
    await db.state.create({
      data: { countryCode: INDIA.code, code: state.code, name: state.name, gstStateCode: state.gst, isUnionTerritory: state.ut ?? false },
    });
    created++;
  }
  console.log(`  geography: India ${country ? "existed" : "created"}; ${created} states/UTs created, ${INDIAN_STATES.length - created} already existed`);
}

async function main() {
  const [{ database }] = await db.$queryRaw<{ database: string }[]>`SELECT DATABASE() AS \`database\``;
  console.log(`Seeding database "${database}"`);
  await seedPermissions();
  await seedRoles();
  await seedSuperAdmin();
  await seedEmailTemplates();
  await seedGeography();
  console.log("Seed complete.");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
