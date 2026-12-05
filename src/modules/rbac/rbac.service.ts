import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isPermissionKey, SUPER_ADMIN_ROLE_SLUG, type PermissionKey } from "@/lib/rbac/permissions";

/**
 * Role and permission management. Callers must already have passed the
 * `roles.manage` / `staff.manage` permission checks (see staffAction); these
 * functions enforce the invariants that must hold regardless of the caller.
 */
export interface RbacActor {
  id: string;
  email: string;
  isSuperAdmin: boolean;
  ipAddress?: string | null;
  userAgent?: string | null;
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

async function permissionIdsFor(keys: readonly string[], tx: Prisma.TransactionClient): Promise<string[]> {
  const invalid = keys.filter((key) => !isPermissionKey(key));
  if (invalid.length) throw new AppError("VALIDATION", `Unknown permissions: ${invalid.join(", ")}`);
  const unique = [...new Set(keys)];
  const rows = await tx.permission.findMany({ where: { key: { in: unique } }, select: { id: true } });
  if (rows.length !== unique.length) throw new AppError("VALIDATION", "Some permissions are not installed. Run the database seed.");
  return rows.map((row) => row.id);
}

export async function createRole(
  actor: RbacActor,
  input: { name: string; description?: string | null; permissions: readonly PermissionKey[] },
) {
  const slug = slugify(input.name);
  if (!slug) throw new AppError("VALIDATION", "Enter a role name.", { name: ["Enter a role name"] });
  if (slug === SUPER_ADMIN_ROLE_SLUG) throw new AppError("CONFLICT", "That role name is reserved.");

  try {
    return await db.$transaction(async (tx) => {
      const permissionIds = await permissionIdsFor(input.permissions, tx);
      const role = await tx.role.create({
        data: {
          name: input.name.trim(),
          slug,
          description: input.description ?? null,
          rolePermissions: { create: permissionIds.map((permissionId) => ({ permissionId })) },
        },
        select: { id: true, name: true, slug: true },
      });
      await writeAuditLog(
        {
          actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY",
          action: "role.created", entityType: "role", entityId: role.id,
          after: { name: role.name, permissions: [...input.permissions].sort() },
          ipAddress: actor.ipAddress, userAgent: actor.userAgent,
        },
        tx,
      );
      return role;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("CONFLICT", "A role with this name already exists.", { name: ["A role with this name already exists"] });
    }
    throw error;
  }
}

/** Replaces a role's permission set. The Super Admin role is immutable. */
export async function setRolePermissions(actor: RbacActor, roleId: string, permissions: readonly PermissionKey[]) {
  return db.$transaction(async (tx) => {
    const role = await tx.role.findUnique({
      where: { id: roleId },
      select: { id: true, slug: true, rolePermissions: { select: { permission: { select: { key: true } } } } },
    });
    if (!role) throw new AppError("NOT_FOUND", "Role not found.");
    if (role.slug === SUPER_ADMIN_ROLE_SLUG) throw new AppError("FORBIDDEN", "The Super Admin role always has every permission.");

    const permissionIds = await permissionIdsFor(permissions, tx);
    await tx.rolePermission.deleteMany({ where: { roleId } });
    await tx.rolePermission.createMany({ data: permissionIds.map((permissionId) => ({ roleId, permissionId })) });

    await writeAuditLog(
      {
        actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY",
        action: "role.permissions_changed", entityType: "role", entityId: roleId,
        before: { permissions: role.rolePermissions.map((rp) => rp.permission.key).sort() },
        after: { permissions: [...new Set(permissions)].sort() },
        ipAddress: actor.ipAddress, userAgent: actor.userAgent,
      },
      tx,
    );
  });
}

/** Deletes a custom role. Built-in roles cannot be deleted. */
export async function deleteRole(actor: RbacActor, roleId: string) {
  await db.$transaction(async (tx) => {
    const role = await tx.role.findUnique({ where: { id: roleId }, select: { id: true, name: true, isSystem: true, _count: { select: { userRoles: true } } } });
    if (!role) throw new AppError("NOT_FOUND", "Role not found.");
    if (role.isSystem) throw new AppError("FORBIDDEN", "Built-in roles cannot be deleted.");
    if (role._count.userRoles > 0) {
      throw new AppError("CONFLICT", `This role is assigned to ${role._count.userRoles} staff member(s). Reassign them first.`);
    }
    await tx.role.delete({ where: { id: roleId } });
    await writeAuditLog(
      {
        actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY",
        action: "role.deleted", entityType: "role", entityId: roleId, before: { name: role.name },
        ipAddress: actor.ipAddress, userAgent: actor.userAgent,
      },
      tx,
    );
  });
}

/**
 * Replaces a staff member's roles.
 * - Staff cannot change their own roles (no self-escalation or self-lockout).
 * - Only a Super Admin can grant or remove the Super Admin role.
 * - The last active Super Admin can never lose the role.
 */
export async function setUserRoles(actor: RbacActor, userId: string, roleIds: readonly string[]) {
  if (userId === actor.id) throw new AppError("FORBIDDEN", "You cannot change your own roles.");

  await db.$transaction(async (tx) => {
    const target = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, type: true, userRoles: { select: { role: { select: { id: true, slug: true } } } } },
    });
    if (!target || target.type !== "STAFF") throw new AppError("NOT_FOUND", "Staff member not found.");

    const uniqueRoleIds = [...new Set(roleIds)];
    const roles = await tx.role.findMany({ where: { id: { in: uniqueRoleIds } }, select: { id: true, slug: true } });
    if (roles.length !== uniqueRoleIds.length) throw new AppError("VALIDATION", "One or more roles do not exist.");

    const hadSuperAdmin = target.userRoles.some(({ role }) => role.slug === SUPER_ADMIN_ROLE_SLUG);
    const willHaveSuperAdmin = roles.some((role) => role.slug === SUPER_ADMIN_ROLE_SLUG);

    if (hadSuperAdmin !== willHaveSuperAdmin && !actor.isSuperAdmin) {
      throw new AppError("FORBIDDEN", "Only a Super Admin can grant or remove the Super Admin role.");
    }
    if (hadSuperAdmin && !willHaveSuperAdmin) {
      // Lock the Super Admin assignments so two concurrent removals cannot both pass this check.
      const [{ remaining }] = await tx.$queryRaw<{ remaining: bigint }[]>`
        SELECT COUNT(*) AS remaining
        FROM user_roles ur
        JOIN roles r ON r.id = ur.role_id
        JOIN users u ON u.id = ur.user_id
        WHERE r.slug = ${SUPER_ADMIN_ROLE_SLUG} AND u.status = 'ACTIVE' AND u.deleted_at IS NULL AND ur.user_id <> ${userId}
        FOR UPDATE`;
      if (Number(remaining) === 0) throw new AppError("CONFLICT", "At least one active Super Admin must remain.");
    }

    await tx.userRole.deleteMany({ where: { userId } });
    if (roles.length) {
      await tx.userRole.createMany({ data: roles.map((role) => ({ userId, roleId: role.id, assignedById: actor.id })) });
    }
    await writeAuditLog(
      {
        actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY",
        action: "staff.roles_changed", entityType: "user", entityId: userId,
        before: { roles: target.userRoles.map(({ role }) => role.slug).sort() },
        after: { roles: roles.map((role) => role.slug).sort() },
        ipAddress: actor.ipAddress, userAgent: actor.userAgent,
      },
      tx,
    );
  });
}
