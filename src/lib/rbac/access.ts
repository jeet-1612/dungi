import "server-only";

import { db } from "@/lib/db";
import {
  ALL_PERMISSION_KEYS,
  isPermissionKey,
  SUPER_ADMIN_ROLE_SLUG,
  type PermissionKey,
} from "@/lib/rbac/permissions";

export interface UserAccess {
  roles: { slug: string; name: string }[];
  permissions: ReadonlySet<PermissionKey>;
  isSuperAdmin: boolean;
}

/** Loads a user's roles and effective permissions from the database. */
export async function loadUserAccess(userId: string): Promise<UserAccess> {
  const assignments = await db.userRole.findMany({
    where: { userId },
    select: {
      role: {
        select: {
          slug: true,
          name: true,
          rolePermissions: { select: { permission: { select: { key: true } } } },
        },
      },
    },
  });

  const roles = assignments.map(({ role }) => ({ slug: role.slug, name: role.name }));
  const isSuperAdmin = roles.some((role) => role.slug === SUPER_ADMIN_ROLE_SLUG);

  const permissions = new Set<PermissionKey>();
  if (isSuperAdmin) {
    ALL_PERMISSION_KEYS.forEach((key) => permissions.add(key));
  } else {
    for (const { role } of assignments) {
      for (const { permission } of role.rolePermissions) {
        // Keys removed from the code registry grant nothing, even if still in the DB.
        if (isPermissionKey(permission.key)) permissions.add(permission.key);
      }
    }
  }
  return { roles, permissions, isSuperAdmin };
}

export function hasPermission(access: UserAccess, permission: PermissionKey): boolean {
  return access.isSuperAdmin || access.permissions.has(permission);
}

export function hasAllPermissions(access: UserAccess, permissions: readonly PermissionKey[]): boolean {
  return permissions.every((permission) => hasPermission(access, permission));
}
