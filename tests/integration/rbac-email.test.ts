import { afterAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { deliverEmail, enqueueEmail } from "@/lib/email/outbox";
import { AppError } from "@/lib/errors";
import { hasPermission, loadUserAccess } from "@/lib/rbac/access";
import { ALL_PERMISSION_KEYS, SUPER_ADMIN_ROLE_SLUG } from "@/lib/rbac/permissions";
import { createRole, deleteRole, setRolePermissions, setUserRoles, type RbacActor } from "@/modules/rbac/rbac.service";
import { assignRole, cleanupTestData, createUser, uniqueEmail } from "../support/factories";

afterAll(cleanupTestData);

async function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => "ok",
    (error: unknown) => (error instanceof AppError ? error.code : `unexpected: ${String(error)}`),
  );
}

async function actorFor(isSuperAdmin: boolean): Promise<RbacActor> {
  const user = await createUser({ type: "STAFF" });
  if (isSuperAdmin) await assignRole(user.id, SUPER_ADMIN_ROLE_SLUG);
  return { id: user.id, email: user.email, isSuperAdmin };
}

describe("seeded RBAC data", () => {
  it("has every registered permission and the default roles", async () => {
    expect(await db.permission.count({ where: { key: { in: [...ALL_PERMISSION_KEYS] } } })).toBe(ALL_PERMISSION_KEYS.length);
    const slugs = (await db.role.findMany({ where: { isSystem: true }, select: { slug: true } })).map((role) => role.slug);
    expect(slugs).toEqual(expect.arrayContaining(["super-admin", "admin", "product-manager", "order-manager"]));
  });
});

describe("loadUserAccess", () => {
  it("gives a Super Admin every permission", async () => {
    const actor = await actorFor(true);
    const access = await loadUserAccess(actor.id);
    expect(access.isSuperAdmin).toBe(true);
    expect(access.permissions.size).toBe(ALL_PERMISSION_KEYS.length);
  });

  it("gives other staff only their roles' permissions", async () => {
    const staff = await createUser({ type: "STAFF" });
    await assignRole(staff.id, "product-manager");
    const access = await loadUserAccess(staff.id);
    expect(access.isSuperAdmin).toBe(false);
    expect(hasPermission(access, "products.edit")).toBe(true);
    expect(hasPermission(access, "orders.view")).toBe(false);
    expect(hasPermission(access, "roles.manage")).toBe(false);
  });

  it("gives a user with no roles nothing", async () => {
    const staff = await createUser({ type: "STAFF" });
    expect((await loadUserAccess(staff.id)).permissions.size).toBe(0);
  });
});

describe("role management invariants", () => {
  it("creates custom roles but reserves the Super Admin name and rejects unknown permissions", async () => {
    const actor = await actorFor(true);
    const role = await createRole(actor, { name: `IT Packers ${Date.now()}`, permissions: ["orders.view", "orders.update"] });
    expect(role.slug.startsWith("it-packers-")).toBe(true);
    expect(await db.rolePermission.count({ where: { roleId: role.id } })).toBe(2);
    expect(await codeOf(createRole(actor, { name: "Super Admin", permissions: [] }))).toBe("CONFLICT");
    expect(await codeOf(createRole(actor, { name: `IT Bad ${Date.now()}`, permissions: ["orders.destroy" as never] }))).toBe("VALIDATION");
    expect(await codeOf(createRole(actor, { name: role.name, permissions: [] }))).toBe("CONFLICT");
  });

  it("never edits the Super Admin role or deletes built-in or assigned roles", async () => {
    const actor = await actorFor(true);
    const superRole = await db.role.findUniqueOrThrow({ where: { slug: SUPER_ADMIN_ROLE_SLUG } });
    const adminRole = await db.role.findUniqueOrThrow({ where: { slug: "admin" } });
    expect(await codeOf(setRolePermissions(actor, superRole.id, []))).toBe("FORBIDDEN");
    expect(await codeOf(deleteRole(actor, adminRole.id))).toBe("FORBIDDEN");

    const custom = await createRole(actor, { name: `IT Temp ${Date.now()}`, permissions: ["orders.view"] });
    const staff = await createUser({ type: "STAFF" });
    await db.userRole.create({ data: { userId: staff.id, roleId: custom.id } });
    expect(await codeOf(deleteRole(actor, custom.id))).toBe("CONFLICT");
    await db.userRole.deleteMany({ where: { roleId: custom.id } });
    expect(await codeOf(deleteRole(actor, custom.id))).toBe("ok");
  });

  it("replaces a role's permissions and audits the change", async () => {
    const actor = await actorFor(true);
    const role = await createRole(actor, { name: `IT Editors ${Date.now()}`, permissions: ["pages.manage"] });
    await setRolePermissions(actor, role.id, ["menus.manage", "banners.manage"]);
    const keys = (await db.rolePermission.findMany({ where: { roleId: role.id }, include: { permission: true } })).map((rp) => rp.permission.key);
    expect(keys.sort()).toEqual(["banners.manage", "menus.manage"]);
    expect(await db.auditLog.count({ where: { entityId: role.id, action: "role.permissions_changed" } })).toBe(1);
  });
});

describe("staff role assignment invariants", () => {
  it("forbids changing your own roles", async () => {
    const actor = await actorFor(true);
    expect(await codeOf(setUserRoles(actor, actor.id, []))).toBe("FORBIDDEN");
  });

  it("only a Super Admin can grant or remove the Super Admin role", async () => {
    const admin = await actorFor(false);
    const target = await createUser({ type: "STAFF" });
    const superRole = await db.role.findUniqueOrThrow({ where: { slug: SUPER_ADMIN_ROLE_SLUG } });
    expect(await codeOf(setUserRoles(admin, target.id, [superRole.id]))).toBe("FORBIDDEN");

    const superAdmin = await actorFor(true);
    expect(await codeOf(setUserRoles(superAdmin, target.id, [superRole.id]))).toBe("ok");
    expect(await codeOf(setUserRoles(admin, target.id, []))).toBe("FORBIDDEN");
    expect(await codeOf(setUserRoles(superAdmin, target.id, []))).toBe("ok");
  });

  it("can assign roles to staff but not to customers", async () => {
    const actor = await actorFor(true);
    const customer = await createUser();
    const role = await db.role.findUniqueOrThrow({ where: { slug: "order-manager" } });
    expect(await codeOf(setUserRoles(actor, customer.id, [role.id]))).toBe("NOT_FOUND");
  });

  it("never removes the last active Super Admin", async () => {
    // Leave only the seeded Super Admin plus one created here holding the role
    // (earlier tests in this file created others; they are test accounts).
    const seeded = await db.user.findUniqueOrThrow({ where: { email: "superadmin@test.local" } });
    const second = await actorFor(true);
    await db.userRole.deleteMany({
      where: { role: { slug: SUPER_ADMIN_ROLE_SLUG }, user: { email: { endsWith: "@it.test" } }, userId: { not: second.id } },
    });
    const otherActive = await db.userRole.count({
      where: { role: { slug: SUPER_ADMIN_ROLE_SLUG }, user: { status: "ACTIVE", deletedAt: null }, userId: { notIn: [seeded.id, second.id] } },
    });
    expect(otherActive).toBe(0);

    // Suspend the seeded one so `second` is the last active Super Admin.
    await db.user.update({ where: { id: seeded.id }, data: { status: "SUSPENDED" } });
    try {
      const actor = { ...second, id: seeded.id, email: seeded.email };
      expect(await codeOf(setUserRoles(actor, second.id, []))).toBe("CONFLICT");
    } finally {
      await db.user.update({ where: { id: seeded.id }, data: { status: "ACTIVE" } });
    }
  });
});

describe("email outbox delivery (development, no SMTP)", () => {
  it("delivers a queued email once and marks it sent", async () => {
    const id = await enqueueEmail({
      templateKey: "auth.verify_email",
      toEmail: uniqueEmail(),
      variables: { firstName: "<Asha>", verifyUrl: "http://localhost:3000/verify-email?token=abc" },
    });
    expect(await deliverEmail(id)).toBe("sent");
    const row = await db.emailOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("SENT");
    expect(row.attempts).toBe(1);
    expect(await deliverEmail(id)).toBe("skipped");
  });

  it("reschedules with backoff when the template is missing", async () => {
    const id = await enqueueEmail({ templateKey: "it.missing_template", toEmail: uniqueEmail(), variables: {} });
    expect(await deliverEmail(id)).toBe("failed");
    const row = await db.emailOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("PENDING");
    expect(row.lastError).toContain("missing or inactive");
    expect(row.scheduledAt.getTime()).toBeGreaterThan(Date.now());
    expect(await deliverEmail(id)).toBe("skipped"); // not due yet
  });
});
