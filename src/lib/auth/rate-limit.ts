import "server-only";

import { sha256Hex } from "@/lib/auth/crypto";
import { db } from "@/lib/db";

export interface RateLimitRule {
  /** Attempts allowed per window. */
  limit: number;
  windowSeconds: number;
  /** How long the key stays blocked once the limit is exceeded. */
  blockSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export const RATE_LIMITS = {
  loginByIp: { limit: 30, windowSeconds: 15 * 60, blockSeconds: 15 * 60 },
  loginByAccount: { limit: 10, windowSeconds: 15 * 60, blockSeconds: 15 * 60 },
  registerByIp: { limit: 10, windowSeconds: 60 * 60, blockSeconds: 60 * 60 },
  passwordResetByIp: { limit: 10, windowSeconds: 60 * 60, blockSeconds: 60 * 60 },
  passwordResetByAccount: { limit: 3, windowSeconds: 60 * 60, blockSeconds: 60 * 60 },
  emailVerificationByUser: { limit: 5, windowSeconds: 60 * 60, blockSeconds: 60 * 60 },
  twoFactorByUser: { limit: 5, windowSeconds: 5 * 60, blockSeconds: 15 * 60 },
} satisfies Record<string, RateLimitRule>;

/** Builds a key without storing raw personal data (emails are hashed). */
export function rateLimitKey(scope: string, identifier: string): string {
  return `${scope}:${sha256Hex(identifier.trim().toLowerCase())}`;
}

/**
 * Fixed-window counter shared by all app processes (MySQL row per key).
 * Counts the attempt and reports whether it may proceed.
 */
export async function consumeRateLimit(key: string, rule: RateLimitRule): Promise<RateLimitResult> {
  // One transaction: the upsert's row lock serializes concurrent requests for
  // the same key, so each one reads back exactly its own count.
  return db.$transaction(async (tx) => {
    // Restart the window when it has elapsed, otherwise increment.
    await tx.$executeRaw`
      INSERT INTO rate_limits (\`key\`, count, window_start, blocked_until, updated_at)
      VALUES (${key}, 1, UTC_TIMESTAMP(3), NULL, UTC_TIMESTAMP(3))
      ON DUPLICATE KEY UPDATE
        count = IF(window_start < UTC_TIMESTAMP(3) - INTERVAL ${rule.windowSeconds} SECOND, 1, count + 1),
        window_start = IF(window_start < UTC_TIMESTAMP(3) - INTERVAL ${rule.windowSeconds} SECOND, UTC_TIMESTAMP(3), window_start),
        updated_at = UTC_TIMESTAMP(3)`;

    const [row] = await tx.$queryRaw<{ count: number; blocked_seconds: bigint | number | null }[]>`
      SELECT count, TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(3), blocked_until) AS blocked_seconds
      FROM rate_limits WHERE \`key\` = ${key}`;

    const blockedSeconds = row?.blocked_seconds == null ? 0 : Number(row.blocked_seconds);
    if (blockedSeconds > 0) return { allowed: false, retryAfterSeconds: blockedSeconds };

    if ((row?.count ?? 0) > rule.limit) {
      await tx.$executeRaw`
        UPDATE rate_limits SET blocked_until = UTC_TIMESTAMP(3) + INTERVAL ${rule.blockSeconds} SECOND
        WHERE \`key\` = ${key}`;
      return { allowed: false, retryAfterSeconds: rule.blockSeconds };
    }
    return { allowed: true, retryAfterSeconds: 0 };
  });
}

/** Clears a key, e.g. after a successful login. */
export async function resetRateLimit(key: string): Promise<void> {
  await db.rateLimit.deleteMany({ where: { key } });
}
