import "server-only";

import { generateToken, sha256Hex } from "@/lib/auth/crypto";
import { db } from "@/lib/db";

/**
 * Database side of sessions. The browser holds a random 256-bit token; the
 * database stores only its SHA-256 hash, so a database leak cannot be replayed.
 * Cookie handling lives in session-cookie.ts.
 */
export const SESSION_POLICY = {
  customer: { lifetimeMs: 30 * 24 * 60 * 60 * 1000 },
  /** Staff: absolute 12h, signed out after 2h of inactivity. */
  staff: { lifetimeMs: 12 * 60 * 60 * 1000, idleMs: 2 * 60 * 60 * 1000 },
  /** A staff session that has passed the password but not yet 2FA. */
  staffPending2fa: { lifetimeMs: 10 * 60 * 1000 },
  /** last_seen_at is written at most this often. */
  touchIntervalMs: 5 * 60 * 1000,
  /** Window during which a password re-entry authorizes sensitive actions. */
  reauthWindowMs: 10 * 60 * 1000,
} as const;

export interface SessionMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
}

export interface CreatedSession {
  token: string;
  sessionId: string;
  expiresAt: Date;
}

export async function createSession(
  userId: string,
  kind: "customer" | "staff",
  meta: SessionMeta = {},
): Promise<CreatedSession> {
  const token = generateToken();
  const lifetime = kind === "customer" ? SESSION_POLICY.customer.lifetimeMs : SESSION_POLICY.staffPending2fa.lifetimeMs;
  const expiresAt = new Date(Date.now() + lifetime);
  const session = await db.session.create({
    data: {
      tokenHash: sha256Hex(token),
      userId,
      expiresAt,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent?.slice(0, 500) ?? null,
    },
    select: { id: true },
  });
  return { token, sessionId: session.id, expiresAt };
}

export type ValidatedSession = NonNullable<Awaited<ReturnType<typeof validateSessionToken>>>;

/**
 * Resolves a cookie token to an active session and user, or null.
 * Expired, idle or orphaned sessions are deleted as they are found.
 */
export async function validateSessionToken(token: string) {
  if (!token || token.length > 100) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: {
      id: true,
      expiresAt: true,
      lastSeenAt: true,
      twoFactorVerifiedAt: true,
      reauthenticatedAt: true,
      user: {
        select: {
          id: true,
          email: true,
          type: true,
          status: true,
          deletedAt: true,
          emailVerifiedAt: true,
          profile: { select: { firstName: true, lastName: true } },
          twoFactor: { select: { enabledAt: true } },
        },
      },
    },
  });
  if (!session) return null;

  const now = Date.now();
  const { user } = session;
  const idleExpired =
    user.type === "STAFF" && now - session.lastSeenAt.getTime() > SESSION_POLICY.staff.idleMs;

  if (session.expiresAt.getTime() <= now || idleExpired || user.status !== "ACTIVE" || user.deletedAt) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  if (now - session.lastSeenAt.getTime() > SESSION_POLICY.touchIntervalMs) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date(now) } });
  }

  return {
    sessionId: session.id,
    expiresAt: session.expiresAt,
    twoFactorVerified: session.twoFactorVerifiedAt !== null,
    reauthenticatedAt: session.reauthenticatedAt,
    user: {
      id: user.id,
      email: user.email,
      type: user.type,
      emailVerified: user.emailVerifiedAt !== null,
      firstName: user.profile?.firstName ?? null,
      lastName: user.profile?.lastName ?? null,
      twoFactorEnabled: Boolean(user.twoFactor?.enabledAt),
    },
  };
}

/**
 * Called after a staff member passes 2FA: issues a fresh token (prevents
 * session fixation) carrying the full staff lifetime.
 */
export async function promoteToVerifiedStaffSession(sessionId: string, meta: SessionMeta = {}): Promise<CreatedSession> {
  const token = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_POLICY.staff.lifetimeMs);
  const now = new Date();
  const session = await db.$transaction(async (tx) => {
    const old = await tx.session.delete({ where: { id: sessionId }, select: { userId: true } });
    return tx.session.create({
      data: {
        tokenHash: sha256Hex(token),
        userId: old.userId,
        expiresAt,
        twoFactorVerifiedAt: now,
        reauthenticatedAt: now,
        ipAddress: meta.ipAddress ?? null,
        userAgent: meta.userAgent?.slice(0, 500) ?? null,
      },
      select: { id: true },
    });
  });
  return { token, sessionId: session.id, expiresAt };
}

/**
 * Marks the current session as 2FA-verified without changing its token, used
 * right after 2FA enrolment so the recovery codes can still be displayed. The
 * token is rotated afterwards by promoteToVerifiedStaffSession().
 */
export async function markSessionTwoFactorVerified(sessionId: string): Promise<void> {
  const now = new Date();
  await db.session.update({
    where: { id: sessionId },
    data: { twoFactorVerifiedAt: now, reauthenticatedAt: now, expiresAt: new Date(now.getTime() + SESSION_POLICY.staff.lifetimeMs) },
  });
}

export async function markSessionReauthenticated(sessionId: string): Promise<void> {
  await db.session.update({ where: { id: sessionId }, data: { reauthenticatedAt: new Date() } });
}

export function isRecentlyReauthenticated(reauthenticatedAt: Date | null): boolean {
  return reauthenticatedAt !== null && Date.now() - reauthenticatedAt.getTime() < SESSION_POLICY.reauthWindowMs;
}

export async function deleteSession(sessionId: string): Promise<void> {
  await db.session.deleteMany({ where: { id: sessionId } });
}

/** Signs a user out everywhere, optionally keeping the current session. */
export async function deleteUserSessions(userId: string, exceptSessionId?: string): Promise<number> {
  const result = await db.session.deleteMany({
    where: { userId, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
  });
  return result.count;
}

export async function deleteExpiredSessions(): Promise<number> {
  const result = await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  return result.count;
}
