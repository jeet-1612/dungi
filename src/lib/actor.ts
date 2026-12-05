import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";

/** Staff member making a change (recorded in audit logs). */
export interface Actor {
  id: string;
  email: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/** Builds an Actor from a staffAction context. */
export function actorFrom(context: { user: { id: string; email: string }; meta: { ipAddress: string; userAgent?: string | null } }): Actor {
  return { id: context.user.id, email: context.user.email, ipAddress: context.meta.ipAddress, userAgent: context.meta.userAgent };
}

/** Admin-activity audit entry written inside the same transaction as the change. */
export function auditAdmin(
  tx: Prisma.TransactionClient,
  actor: Actor,
  entry: { action: string; entityType: string; entityId: string; before?: Prisma.InputJsonValue; after?: Prisma.InputJsonValue; description?: string },
) {
  return writeAuditLog(
    { actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY", ipAddress: actor.ipAddress, userAgent: actor.userAgent, ...entry },
    tx,
  );
}
