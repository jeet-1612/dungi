import "server-only";

import { Prisma, type UserType } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { decryptSecret, encryptSecret, generateToken, sha256Hex } from "@/lib/auth/crypto";
import { hashPassword, passwordNeedsRehash, verifyDummyPassword, verifyPassword } from "@/lib/auth/password";
import { consumeRateLimit, RATE_LIMITS, rateLimitKey, resetRateLimit } from "@/lib/auth/rate-limit";
import { markSessionReauthenticated, type SessionMeta } from "@/lib/auth/session";
import {
  buildOtpAuthUri,
  generateRecoveryCodes,
  generateTotpSecret,
  normalizeRecoveryCode,
  verifyTotpCode,
} from "@/lib/auth/totp";
import { db } from "@/lib/db";
import { enqueueEmail } from "@/lib/email/outbox";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import type { LoginInput, RegisterInput, ResetPasswordInput } from "@/modules/auth/auth.schemas";

export const AUTH_POLICY = {
  maxFailedLogins: 5,
  lockoutMs: 15 * 60 * 1000,
  emailVerificationTtlMs: 24 * 60 * 60 * 1000,
  passwordResetTtlMs: 60 * 60 * 1000,
  totpIssuer: "SHREE COLLECTION",
} as const;

const INVALID_CREDENTIALS = "Incorrect email or password.";

type Meta = SessionMeta & { ipAddress: string };

async function enforceRateLimit(key: string, rule: (typeof RATE_LIMITS)[keyof typeof RATE_LIMITS], message: string) {
  const result = await consumeRateLimit(key, rule);
  if (!result.allowed) {
    const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
    throw new AppError("RATE_LIMITED", `${message} Please try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`);
  }
}

function twoFactorKey(): Buffer {
  return Buffer.from(env.TWO_FACTOR_ENCRYPTION_KEY, "base64");
}

// ---------------------------------------------------------------------------
// Registration and email verification
// ---------------------------------------------------------------------------

export async function registerCustomer(input: RegisterInput, meta: Meta) {
  await enforceRateLimit(rateLimitKey("register:ip", meta.ipAddress), RATE_LIMITS.registerByIp, "Too many sign-up attempts.");

  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    throw new AppError("CONFLICT", "An account with this email already exists.", {
      email: ["An account with this email already exists. Sign in or reset your password."],
    });
  }

  const passwordHash = await hashPassword(input.password);
  const verificationToken = generateToken();

  try {
    return await db.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          passwordHash,
          type: "CUSTOMER",
          passwordChangedAt: new Date(),
          profile: { create: { firstName: input.firstName, lastName: input.lastName ?? null } },
        },
        select: { id: true, email: true },
      });
      await tx.emailVerification.create({
        data: {
          userId: user.id,
          email: user.email,
          tokenHash: sha256Hex(verificationToken),
          expiresAt: new Date(Date.now() + AUTH_POLICY.emailVerificationTtlMs),
        },
      });
      const emailId = await enqueueEmail(
        {
          templateKey: "auth.verify_email",
          toEmail: user.email,
          toName: input.firstName,
          variables: { firstName: input.firstName, verifyUrl: `${env.APP_URL}/verify-email?token=${verificationToken}` },
        },
        tx,
      );
      await writeAuditLog(
        { actorId: user.id, actorEmail: user.email, actorType: "CUSTOMER", category: "AUTH", action: "auth.registered", entityType: "user", entityId: user.id, ...meta },
        tx,
      );
      return { userId: user.id, emailId };
    });
  } catch (error) {
    // Two simultaneous sign-ups with the same email: the unique index decides.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("CONFLICT", "An account with this email already exists.", {
        email: ["An account with this email already exists. Sign in or reset your password."],
      });
    }
    throw error;
  }
}

export async function verifyEmail(token: string, meta: Meta) {
  const record = await db.emailVerification.findUnique({
    where: { tokenHash: sha256Hex(token) },
    select: { id: true, userId: true, email: true, expiresAt: true, usedAt: true, user: { select: { email: true } } },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date() || record.email !== record.user.email) {
    throw new AppError("INVALID_TOKEN", "This verification link is invalid or has expired. Request a new one from your account.");
  }

  await db.$transaction(async (tx) => {
    // Single use even under concurrent clicks: only one request can claim it.
    const claimed = await tx.emailVerification.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new AppError("INVALID_TOKEN", "This verification link has already been used.");
    await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } });
    await writeAuditLog(
      { actorId: record.userId, actorEmail: record.email, actorType: "CUSTOMER", category: "AUTH", action: "auth.email_verified", entityType: "user", entityId: record.userId, ...meta },
      tx,
    );
  });
}

export async function resendEmailVerification(userId: string) {
  await enforceRateLimit(rateLimitKey("verify:user", userId), RATE_LIMITS.emailVerificationByUser, "Too many verification emails requested.");

  const user = await db.user.findUnique({
    where: { id: userId },
    select: { email: true, emailVerifiedAt: true, profile: { select: { firstName: true } } },
  });
  if (!user) throw new AppError("NOT_FOUND", "Account not found.");
  if (user.emailVerifiedAt) return { emailId: null };

  const token = generateToken();
  const emailId = await db.$transaction(async (tx) => {
    // Older links stop working once a new one is issued.
    await tx.emailVerification.updateMany({ where: { userId, usedAt: null }, data: { usedAt: new Date() } });
    await tx.emailVerification.create({
      data: { userId, email: user.email, tokenHash: sha256Hex(token), expiresAt: new Date(Date.now() + AUTH_POLICY.emailVerificationTtlMs) },
    });
    return enqueueEmail(
      {
        templateKey: "auth.verify_email",
        toEmail: user.email,
        toName: user.profile?.firstName,
        variables: { firstName: user.profile?.firstName ?? "there", verifyUrl: `${env.APP_URL}/verify-email?token=${token}` },
      },
      tx,
    );
  });
  return { emailId };
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

/**
 * Verifies credentials for one portal (admin = STAFF only) or for "ANY" account
 * type (the storefront sign-in, which hands staff on to the 2FA step).
 * Every failure returns the same message so responses never reveal whether an
 * email is registered or which portal it belongs to.
 */
export async function authenticate(input: LoginInput, portal: UserType | "ANY", meta: Meta) {
  const accountKey = rateLimitKey(`login:${portal}`, input.email);
  await enforceRateLimit(rateLimitKey("login:ip", meta.ipAddress), RATE_LIMITS.loginByIp, "Too many sign-in attempts.");
  await enforceRateLimit(accountKey, RATE_LIMITS.loginByAccount, "Too many sign-in attempts.");

  const user = await db.user.findUnique({
    where: { email: input.email },
    select: {
      id: true, email: true, type: true, status: true, deletedAt: true, passwordHash: true,
      lockedUntil: true, failedLoginCount: true, twoFactor: { select: { enabledAt: true } },
    },
  });

  const auditFailure = (reason: string, userId?: string) =>
    writeAuditLog({
      actorId: userId ?? null, actorEmail: input.email, actorType: portal === "STAFF" ? "STAFF" : "CUSTOMER",
      category: "SECURITY", action: "auth.login_failed", metadata: { reason, portal }, ...meta,
    });

  if (!user || !user.passwordHash || user.deletedAt) {
    await verifyDummyPassword(input.password);
    await auditFailure("unknown_account");
    throw new AppError("UNAUTHENTICATED", INVALID_CREDENTIALS);
  }

  if (user.lockedUntil && user.lockedUntil > new Date()) {
    await auditFailure("account_locked", user.id);
    throw new AppError("RATE_LIMITED", "This account is temporarily locked after several failed attempts. Please try again later or reset your password.");
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    const failures = user.failedLoginCount + 1;
    const lock = failures >= AUTH_POLICY.maxFailedLogins;
    await db.user.update({
      where: { id: user.id },
      data: lock
        ? { failedLoginCount: 0, lockedUntil: new Date(Date.now() + AUTH_POLICY.lockoutMs) }
        : { failedLoginCount: failures },
    });
    await auditFailure(lock ? "wrong_password_locked" : "wrong_password", user.id);
    throw new AppError("UNAUTHENTICATED", INVALID_CREDENTIALS);
  }

  if (portal !== "ANY" && user.type !== portal) {
    await auditFailure("wrong_portal", user.id);
    throw new AppError("UNAUTHENTICATED", INVALID_CREDENTIALS);
  }
  if (user.status !== "ACTIVE") {
    await auditFailure(`status_${user.status.toLowerCase()}`, user.id);
    throw new AppError("FORBIDDEN", "This account is not active. Please contact support.");
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      lastLoginIp: meta.ipAddress,
      ...(passwordNeedsRehash(user.passwordHash) ? { passwordHash: await hashPassword(input.password) } : {}),
    },
  });
  await resetRateLimit(accountKey);
  await writeAuditLog({
    actorId: user.id, actorEmail: user.email, actorType: user.type === "STAFF" ? "STAFF" : "CUSTOMER",
    category: "AUTH", action: "auth.login_password_ok", entityType: "user", entityId: user.id,
    metadata: { portal }, ...meta,
  });

  return { userId: user.id, email: user.email, type: user.type, twoFactorEnabled: Boolean(user.twoFactor?.enabledAt) };
}

// ---------------------------------------------------------------------------
// Password reset
// ---------------------------------------------------------------------------

/** Always behaves the same whether or not the email is registered. */
export async function requestPasswordReset(email: string, meta: Meta) {
  await enforceRateLimit(rateLimitKey("reset:ip", meta.ipAddress), RATE_LIMITS.passwordResetByIp, "Too many reset requests.");
  const accountLimit = await consumeRateLimit(rateLimitKey("reset:account", email), RATE_LIMITS.passwordResetByAccount);
  if (!accountLimit.allowed) return { emailId: null }; // silent: do not reveal the account exists

  const user = await db.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true, deletedAt: true, profile: { select: { firstName: true } } },
  });
  if (!user || user.deletedAt || user.status !== "ACTIVE") return { emailId: null };

  const token = generateToken();
  const emailId = await db.$transaction(async (tx) => {
    await tx.passwordReset.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } });
    await tx.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(token),
        expiresAt: new Date(Date.now() + AUTH_POLICY.passwordResetTtlMs),
        ipAddress: meta.ipAddress,
      },
    });
    await writeAuditLog(
      { actorId: user.id, actorEmail: user.email, actorType: "SYSTEM", category: "SECURITY", action: "auth.password_reset_requested", entityType: "user", entityId: user.id, ...meta },
      tx,
    );
    return enqueueEmail(
      {
        templateKey: "auth.password_reset",
        toEmail: user.email,
        toName: user.profile?.firstName,
        variables: { firstName: user.profile?.firstName ?? "there", resetUrl: `${env.APP_URL}/reset-password?token=${token}` },
      },
      tx,
    );
  });
  return { emailId };
}

export async function resetPassword(input: ResetPasswordInput, meta: Meta) {
  const record = await db.passwordReset.findUnique({
    where: { tokenHash: sha256Hex(input.token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true, user: { select: { email: true, emailVerifiedAt: true } } },
  });
  if (!record || record.usedAt || record.expiresAt <= new Date()) {
    throw new AppError("INVALID_TOKEN", "This reset link is invalid or has expired. Please request a new one.");
  }

  const passwordHash = await hashPassword(input.password);
  await db.$transaction(async (tx) => {
    const claimed = await tx.passwordReset.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count !== 1) throw new AppError("INVALID_TOKEN", "This reset link has already been used.");
    await tx.user.update({
      where: { id: record.userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginCount: 0,
        lockedUntil: null,
        // The link reached the inbox, which proves ownership of the address.
        ...(record.user.emailVerifiedAt ? {} : { emailVerifiedAt: new Date() }),
      },
    });
    // A password change signs the account out everywhere.
    await tx.session.deleteMany({ where: { userId: record.userId } });
    await writeAuditLog(
      { actorId: record.userId, actorEmail: record.user.email, actorType: "SYSTEM", category: "SECURITY", action: "auth.password_reset_completed", entityType: "user", entityId: record.userId, ...meta },
      tx,
    );
  });
}

// ---------------------------------------------------------------------------
// Staff two-factor authentication
// ---------------------------------------------------------------------------

export async function beginTwoFactorSetup(userId: string, accountName: string) {
  const existing = await db.userTwoFactor.findUnique({ where: { userId }, select: { enabledAt: true } });
  if (existing?.enabledAt) throw new AppError("CONFLICT", "Two-factor authentication is already enabled.");

  const secret = generateTotpSecret();
  const secretEncrypted = encryptSecret(secret, twoFactorKey());
  await db.userTwoFactor.upsert({
    where: { userId },
    create: { userId, secretEncrypted },
    update: { secretEncrypted, lastUsedStep: null },
  });
  return { secret, otpauthUri: buildOtpAuthUri({ secret, accountName, issuer: AUTH_POLICY.totpIssuer }) };
}

/** Confirms enrolment with a first valid code; returns recovery codes (shown once). */
export async function confirmTwoFactorSetup(userId: string, code: string, meta: Meta) {
  await enforceRateLimit(rateLimitKey("2fa:user", userId), RATE_LIMITS.twoFactorByUser, "Too many attempts.");
  const record = await db.userTwoFactor.findUnique({ where: { userId } });
  if (!record) throw new AppError("NOT_FOUND", "Start the setup again.");
  if (record.enabledAt) throw new AppError("CONFLICT", "Two-factor authentication is already enabled.");

  const step = verifyTotpCode(decryptSecret(record.secretEncrypted, twoFactorKey()), code);
  if (step === null) throw new AppError("VALIDATION", "That code is not valid. Check the time on your phone and try again.", { code: ["Invalid code"] });

  const recoveryCodes = generateRecoveryCodes();
  await db.$transaction(async (tx) => {
    await tx.userTwoFactor.update({ where: { userId }, data: { enabledAt: new Date(), lastUsedStep: BigInt(step) } });
    await tx.userRecoveryCode.deleteMany({ where: { userId } });
    await tx.userRecoveryCode.createMany({
      data: recoveryCodes.map((value) => ({ userId, codeHash: sha256Hex(normalizeRecoveryCode(value)) })),
    });
    await writeAuditLog(
      { actorId: userId, actorType: "STAFF", category: "SECURITY", action: "auth.2fa_enabled", entityType: "user", entityId: userId, ...meta },
      tx,
    );
  });
  await resetRateLimit(rateLimitKey("2fa:user", userId));
  return { recoveryCodes };
}

/** Verifies an authenticator code or a single-use recovery code at sign-in. */
export async function verifyTwoFactorChallenge(userId: string, code: string, meta: Meta) {
  await enforceRateLimit(rateLimitKey("2fa:user", userId), RATE_LIMITS.twoFactorByUser, "Too many attempts.");
  const record = await db.userTwoFactor.findUnique({ where: { userId } });
  if (!record?.enabledAt) throw new AppError("FORBIDDEN", "Two-factor authentication is not set up for this account.");

  const isTotp = /^\d{6}$/.test(code.replace(/\s+/g, ""));
  let method: "totp" | "recovery_code" | null = null;

  if (isTotp) {
    const step = verifyTotpCode(decryptSecret(record.secretEncrypted, twoFactorKey()), code, {
      lastUsedStep: record.lastUsedStep === null ? null : Number(record.lastUsedStep),
    });
    if (step !== null) {
      // Conditional write: a code can be accepted once, even by concurrent requests.
      const claimed = await db.userTwoFactor.updateMany({
        where: { userId, OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: BigInt(step) } }] },
        data: { lastUsedStep: BigInt(step) },
      });
      if (claimed.count === 1) method = "totp";
    }
  } else {
    const claimed = await db.userRecoveryCode.updateMany({
      where: { userId, codeHash: sha256Hex(normalizeRecoveryCode(code)), usedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 1) method = "recovery_code";
  }

  if (!method) {
    await writeAuditLog({ actorId: userId, actorType: "STAFF", category: "SECURITY", action: "auth.2fa_failed", ...meta });
    throw new AppError("VALIDATION", "That code is not valid.", { code: ["Invalid code"] });
  }

  await resetRateLimit(rateLimitKey("2fa:user", userId));
  await writeAuditLog({
    actorId: userId, actorType: "STAFF", category: "AUTH", action: "auth.login_succeeded",
    entityType: "user", entityId: userId, metadata: { secondFactor: method }, ...meta,
  });
  return { method };
}

// ---------------------------------------------------------------------------
// Step-up re-authentication for sensitive operations
// ---------------------------------------------------------------------------

export async function reauthenticate(userId: string, sessionId: string, password: string, meta: Meta) {
  await enforceRateLimit(rateLimitKey("reauth:user", userId), RATE_LIMITS.loginByAccount, "Too many attempts.");
  const user = await db.user.findUnique({ where: { id: userId }, select: { passwordHash: true, email: true } });
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
    await writeAuditLog({ actorId: userId, actorType: "STAFF", category: "SECURITY", action: "auth.reauth_failed", ...meta });
    throw new AppError("VALIDATION", "Incorrect password.", { password: ["Incorrect password"] });
  }
  await markSessionReauthenticated(sessionId);
  await writeAuditLog({ actorId: userId, actorEmail: user.email, actorType: "STAFF", category: "SECURITY", action: "auth.reauthenticated", ...meta });
}
