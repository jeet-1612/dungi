import { afterAll, describe, expect, it } from "vitest";

import { decryptSecret } from "@/lib/auth/crypto";
import { consumeRateLimit, rateLimitKey, resetRateLimit } from "@/lib/auth/rate-limit";
import {
  createSession,
  isRecentlyReauthenticated,
  markSessionTwoFactorVerified,
  promoteToVerifiedStaffSession,
  SESSION_POLICY,
  validateSessionToken,
} from "@/lib/auth/session";
import { currentTotpStep, generateTotpCode } from "@/lib/auth/totp";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  beginTwoFactorSetup,
  confirmTwoFactorSetup,
  reauthenticate,
  verifyTwoFactorChallenge,
} from "@/modules/auth/auth.service";
import { cleanupTestData, createUser, TEST_PASSWORD, testMeta } from "../support/factories";

afterAll(cleanupTestData);

async function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => "ok",
    (error: unknown) => (error instanceof AppError ? error.code : `unexpected: ${String(error)}`),
  );
}

describe("sessions", () => {
  it("validates a customer session and stores only the token hash", async () => {
    const { id } = await createUser();
    const session = await createSession(id, "customer");
    const row = await db.session.findUniqueOrThrow({ where: { id: session.sessionId } });
    expect(row.tokenHash).not.toBe(session.token);
    expect(row.tokenHash).toHaveLength(64);
    const valid = await validateSessionToken(session.token);
    expect(valid?.user.id).toBe(id);
    expect(await validateSessionToken("not-a-real-token")).toBeNull();
  });

  it("deletes expired sessions and sessions of inactive users", async () => {
    const { id } = await createUser();
    const expired = await createSession(id, "customer");
    await db.session.update({ where: { id: expired.sessionId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await validateSessionToken(expired.token)).toBeNull();
    expect(await db.session.count({ where: { id: expired.sessionId } })).toBe(0);

    const live = await createSession(id, "customer");
    await db.user.update({ where: { id }, data: { status: "SUSPENDED" } });
    expect(await validateSessionToken(live.token)).toBeNull();
  });

  it("signs staff out after the idle timeout", async () => {
    const { id } = await createUser({ type: "STAFF" });
    const session = await createSession(id, "staff");
    await db.session.update({
      where: { id: session.sessionId },
      data: { lastSeenAt: new Date(Date.now() - SESSION_POLICY.staff.idleMs - 1000) },
    });
    expect(await validateSessionToken(session.token)).toBeNull();
  });

  it("staff sessions start unverified, short-lived, and rotate the token after 2FA", async () => {
    const { id } = await createUser({ type: "STAFF" });
    const pending = await createSession(id, "staff");
    expect(pending.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(SESSION_POLICY.staffPending2fa.lifetimeMs);
    expect((await validateSessionToken(pending.token))?.twoFactorVerified).toBe(false);

    const promoted = await promoteToVerifiedStaffSession(pending.sessionId);
    expect(promoted.token).not.toBe(pending.token);
    expect(await validateSessionToken(pending.token)).toBeNull();
    const valid = await validateSessionToken(promoted.token);
    expect(valid?.twoFactorVerified).toBe(true);
    expect(isRecentlyReauthenticated(valid!.reauthenticatedAt)).toBe(true);
  });

  it("marks a session verified in place (used right after 2FA enrolment)", async () => {
    const { id } = await createUser({ type: "STAFF" });
    const pending = await createSession(id, "staff");
    await markSessionTwoFactorVerified(pending.sessionId);
    expect((await validateSessionToken(pending.token))?.twoFactorVerified).toBe(true);
  });
});

describe("rate limiting", () => {
  it("allows up to the limit, then blocks until reset", async () => {
    const rule = { limit: 3, windowSeconds: 60, blockSeconds: 60 };
    const key = rateLimitKey("it-test", `${Date.now()}-${Math.random()}`);
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await consumeRateLimit(key, rule));
    expect(results.map((result) => result.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.retryAfterSeconds).toBeGreaterThan(0);
    await resetRateLimit(key);
    expect((await consumeRateLimit(key, rule)).allowed).toBe(true);
    await resetRateLimit(key);
  });

  it("counts concurrent requests atomically", async () => {
    const rule = { limit: 5, windowSeconds: 60, blockSeconds: 60 };
    const key = rateLimitKey("it-test", `${Date.now()}-${Math.random()}`);
    const results = await Promise.all(Array.from({ length: 10 }, () => consumeRateLimit(key, rule)));
    expect(results.filter((result) => result.allowed)).toHaveLength(5);
    await resetRateLimit(key);
  });
});

describe("staff two-factor authentication", () => {
  async function enrolledStaff() {
    const staff = await createUser({ type: "STAFF" });
    const { secret, otpauthUri } = await beginTwoFactorSetup(staff.id, staff.email);
    expect(otpauthUri).toContain(encodeURIComponent(staff.email));
    // The secret is stored encrypted, never in plain text.
    const stored = await db.userTwoFactor.findUniqueOrThrow({ where: { userId: staff.id } });
    expect(stored.secretEncrypted).not.toContain(secret);
    expect(decryptSecret(stored.secretEncrypted, Buffer.from(process.env.TWO_FACTOR_ENCRYPTION_KEY!, "base64"))).toBe(secret);
    return { staff, secret };
  }

  it("rejects a wrong code during enrolment and accepts the right one", async () => {
    const { staff, secret } = await enrolledStaff();
    expect(await codeOf(confirmTwoFactorSetup(staff.id, "000000", testMeta()))).toBe("VALIDATION");
    const { recoveryCodes } = await confirmTwoFactorSetup(staff.id, generateTotpCode(secret, currentTotpStep()), testMeta());
    expect(recoveryCodes).toHaveLength(10);
    expect(await db.userRecoveryCode.count({ where: { userId: staff.id } })).toBe(10);
    expect(await codeOf(beginTwoFactorSetup(staff.id, staff.email))).toBe("CONFLICT");
  });

  it("never accepts the same authenticator code twice", async () => {
    const { staff, secret } = await enrolledStaff();
    const step = currentTotpStep();
    await confirmTwoFactorSetup(staff.id, generateTotpCode(secret, step), testMeta());

    // The enrolment code was consumed; it cannot be replayed at sign-in.
    expect(await codeOf(verifyTwoFactorChallenge(staff.id, generateTotpCode(secret, step), testMeta()))).toBe("VALIDATION");
    // The next code (within the allowed drift) works exactly once.
    const next = generateTotpCode(secret, step + 1);
    expect(await verifyTwoFactorChallenge(staff.id, next, testMeta())).toEqual({ method: "totp" });
    expect(await codeOf(verifyTwoFactorChallenge(staff.id, next, testMeta()))).toBe("VALIDATION");
  });

  it("accepts each recovery code once, in any letter case", async () => {
    const { staff, secret } = await enrolledStaff();
    const { recoveryCodes } = await confirmTwoFactorSetup(staff.id, generateTotpCode(secret, currentTotpStep()), testMeta());
    const code = recoveryCodes[0]!;
    expect(await verifyTwoFactorChallenge(staff.id, code.toLowerCase(), testMeta())).toEqual({ method: "recovery_code" });
    expect(await codeOf(verifyTwoFactorChallenge(staff.id, code, testMeta()))).toBe("VALIDATION");
  });

  it("refuses a challenge when 2FA is not set up", async () => {
    const staff = await createUser({ type: "STAFF" });
    expect(await codeOf(verifyTwoFactorChallenge(staff.id, "123456", testMeta()))).toBe("FORBIDDEN");
  });

  it("blocks further attempts after too many wrong codes", async () => {
    const { staff, secret } = await enrolledStaff();
    await confirmTwoFactorSetup(staff.id, generateTotpCode(secret, currentTotpStep()), testMeta());
    const outcomes = [];
    for (let i = 0; i < 6; i++) outcomes.push(await codeOf(verifyTwoFactorChallenge(staff.id, "000000", testMeta())));
    expect(outcomes.slice(0, 5)).toEqual(Array(5).fill("VALIDATION"));
    expect(outcomes[5]).toBe("RATE_LIMITED");
  });
});

describe("step-up re-authentication", () => {
  it("requires the correct password and records the time", async () => {
    const staff = await createUser({ type: "STAFF" });
    const session = await createSession(staff.id, "staff");
    expect(await codeOf(reauthenticate(staff.id, session.sessionId, "wrong-password", testMeta()))).toBe("VALIDATION");
    await reauthenticate(staff.id, session.sessionId, TEST_PASSWORD, testMeta());
    const row = await db.session.findUniqueOrThrow({ where: { id: session.sessionId } });
    expect(isRecentlyReauthenticated(row.reauthenticatedAt)).toBe(true);
    expect(isRecentlyReauthenticated(new Date(Date.now() - SESSION_POLICY.reauthWindowMs - 1000))).toBe(false);
  });
});
