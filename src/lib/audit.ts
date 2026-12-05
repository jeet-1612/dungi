import "server-only";

import type { AuditActorType, AuditCategory, Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

type DbClient = typeof db | Prisma.TransactionClient;

export interface AuditEntry {
  actorId?: string | null;
  actorEmail?: string | null;
  actorType: AuditActorType;
  category: AuditCategory;
  /** Dotted action, e.g. "auth.login_failed", "role.permissions_changed". */
  action: string;
  entityType?: string | null;
  entityId?: string | null;
  description?: string | null;
  before?: Prisma.InputJsonValue;
  after?: Prisma.InputJsonValue;
  metadata?: Prisma.InputJsonValue;
  ipAddress?: string | null;
  userAgent?: string | null;
}

/**
 * Appends an audit record. Pass a transaction client to make the log part of
 * the same transaction as the change it describes. Never put secrets
 * (passwords, tokens, TOTP secrets) into before/after/metadata.
 */
export async function writeAuditLog(entry: AuditEntry, client: DbClient = db): Promise<void> {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId ?? null,
      actorEmail: entry.actorEmail ?? null,
      actorType: entry.actorType,
      category: entry.category,
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      description: entry.description?.slice(0, 500) ?? null,
      before: entry.before,
      after: entry.after,
      metadata: entry.metadata,
      ipAddress: entry.ipAddress ?? null,
      userAgent: entry.userAgent?.slice(0, 500) ?? null,
    },
  });
}
