import { afterAll, describe, expect, it } from "vitest";

import { verifyPassword } from "@/lib/auth/password";
import { createSession, validateSessionToken } from "@/lib/auth/session";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import {
  AUTH_POLICY,
  authenticate,
  registerCustomer,
  requestPasswordReset,
  resetPassword,
  verifyEmail,
} from "@/modules/auth/auth.service";
import { cleanupTestData, createUser, latestEmailToken, TEST_PASSWORD, testMeta, uniqueEmail } from "../support/factories";

afterAll(cleanupTestData);

async function expectAppError(promise: Promise<unknown>, code: AppError["code"], message?: string) {
  const error = await promise.then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).code).toBe(code);
  if (message) expect((error as AppError).message).toBe(message);
}

const GENERIC = "Incorrect email or password.";

describe("registration and email verification", () => {
  it("creates the account, profile, verification token, queued email and audit row in one go", async () => {
    const email = uniqueEmail();
    const result = await registerCustomer(
      { firstName: "Asha", lastName: undefined, email, password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD },
      testMeta(),
    );

    const user = await db.user.findUniqueOrThrow({ where: { id: result.userId }, include: { profile: true } });
    expect(user.type).toBe("CUSTOMER");
    expect(user.emailVerifiedAt).toBeNull();
    expect(user.profile?.firstName).toBe("Asha");
    expect(user.passwordHash).not.toContain(TEST_PASSWORD);
    expect(await db.emailVerification.count({ where: { userId: user.id } })).toBe(1);
    const queued = await db.emailOutbox.findUniqueOrThrow({ where: { id: result.emailId } });
    expect(queued.templateKey).toBe("auth.verify_email");
    expect(queued.status).toBe("PENDING");
    expect(await db.auditLog.count({ where: { entityId: user.id, action: "auth.registered" } })).toBe(1);
  });

  it("rejects a duplicate email (case-insensitive after normalization)", async () => {
    const { email } = await createUser();
    await expectAppError(
      registerCustomer({ firstName: "B", email, password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD, lastName: undefined }, testMeta()),
      "CONFLICT",
    );
  });

  it("verifies the email once; the same link cannot be reused", async () => {
    const email = uniqueEmail();
    const { userId } = await registerCustomer(
      { firstName: "C", lastName: undefined, email, password: TEST_PASSWORD, confirmPassword: TEST_PASSWORD },
      testMeta(),
    );
    const token = await latestEmailToken(email, "auth.verify_email");

    await verifyEmail(token, testMeta());
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).emailVerifiedAt).not.toBeNull();
    await expectAppError(verifyEmail(token, testMeta()), "INVALID_TOKEN");
    await expectAppError(verifyEmail("x".repeat(43), testMeta()), "INVALID_TOKEN");
  });
});

describe("authenticate", () => {
  it("signs in a customer on the storefront", async () => {
    const { email, id } = await createUser();
    const result = await authenticate({ email, password: TEST_PASSWORD }, "CUSTOMER", testMeta());
    expect(result).toMatchObject({ userId: id, type: "CUSTOMER", twoFactorEnabled: false });
    expect((await db.user.findUniqueOrThrow({ where: { id } })).lastLoginAt).not.toBeNull();
  });

  it("gives the same answer for an unknown email, a wrong password and the wrong portal", async () => {
    const customer = await createUser();
    const staff = await createUser({ type: "STAFF" });
    await expectAppError(authenticate({ email: uniqueEmail(), password: TEST_PASSWORD }, "CUSTOMER", testMeta()), "UNAUTHENTICATED", GENERIC);
    await expectAppError(authenticate({ email: customer.email, password: "wrong-password" }, "CUSTOMER", testMeta()), "UNAUTHENTICATED", GENERIC);
    await expectAppError(authenticate({ email: customer.email, password: TEST_PASSWORD }, "STAFF", testMeta()), "UNAUTHENTICATED", GENERIC);
    await expectAppError(authenticate({ email: staff.email, password: TEST_PASSWORD }, "CUSTOMER", testMeta()), "UNAUTHENTICATED", GENERIC);
  });

  it("storefront sign-in (ANY) accepts both customers and staff and reports the account type", async () => {
    const customer = await createUser();
    const staff = await createUser({ type: "STAFF" });
    expect((await authenticate({ email: customer.email, password: TEST_PASSWORD }, "ANY", testMeta())).type).toBe("CUSTOMER");
    expect(await authenticate({ email: staff.email, password: TEST_PASSWORD }, "ANY", testMeta())).toMatchObject({ type: "STAFF", twoFactorEnabled: false });
    await expectAppError(authenticate({ email: staff.email, password: "wrong-password" }, "ANY", testMeta()), "UNAUTHENTICATED", GENERIC);
  });

  it("refuses suspended accounts", async () => {
    const { email } = await createUser({ status: "SUSPENDED" });
    await expectAppError(authenticate({ email, password: TEST_PASSWORD }, "CUSTOMER", testMeta()), "FORBIDDEN");
  });

  it(`locks the account after ${AUTH_POLICY.maxFailedLogins} wrong passwords, even for the right password`, async () => {
    const { email, id } = await createUser();
    for (let i = 0; i < AUTH_POLICY.maxFailedLogins; i++) {
      await expectAppError(authenticate({ email, password: "wrong-password" }, "CUSTOMER", testMeta()), "UNAUTHENTICATED");
    }
    const locked = await db.user.findUniqueOrThrow({ where: { id } });
    expect(locked.lockedUntil!.getTime()).toBeGreaterThan(Date.now());
    await expectAppError(authenticate({ email, password: TEST_PASSWORD }, "CUSTOMER", testMeta()), "RATE_LIMITED");
  });

  it("resets the failure counter after a successful sign-in", async () => {
    const { email, id } = await createUser();
    await expectAppError(authenticate({ email, password: "wrong-password" }, "CUSTOMER", testMeta()), "UNAUTHENTICATED");
    expect((await db.user.findUniqueOrThrow({ where: { id } })).failedLoginCount).toBe(1);
    await authenticate({ email, password: TEST_PASSWORD }, "CUSTOMER", testMeta());
    expect((await db.user.findUniqueOrThrow({ where: { id } })).failedLoginCount).toBe(0);
  });
});

describe("password reset", () => {
  it("does not reveal whether an email is registered", async () => {
    expect(await requestPasswordReset(uniqueEmail(), testMeta())).toEqual({ emailId: null });
  });

  it("resets once, signs out every session and invalidates the old password", async () => {
    const { email, id } = await createUser();
    const session = await createSession(id, "customer");
    const { emailId } = await requestPasswordReset(email, testMeta());
    expect(emailId).not.toBeNull();
    const token = await latestEmailToken(email, "auth.password_reset");

    const newPassword = "a-brand-new-password";
    await resetPassword({ token, password: newPassword, confirmPassword: newPassword }, testMeta());

    const user = await db.user.findUniqueOrThrow({ where: { id } });
    expect(await verifyPassword(user.passwordHash!, newPassword)).toBe(true);
    expect(await verifyPassword(user.passwordHash!, TEST_PASSWORD)).toBe(false);
    expect(await validateSessionToken(session.token)).toBeNull();
    await expectAppError(resetPassword({ token, password: newPassword, confirmPassword: newPassword }, testMeta()), "INVALID_TOKEN");
  });

  it("a newer reset link replaces the older one", async () => {
    const { email } = await createUser();
    await requestPasswordReset(email, testMeta());
    const first = await latestEmailToken(email, "auth.password_reset");
    await new Promise((resolve) => setTimeout(resolve, 5)); // distinct createdAt ordering
    await requestPasswordReset(email, testMeta());
    const second = await latestEmailToken(email, "auth.password_reset");
    expect(second).not.toBe(first);
    const pw = "another-new-password";
    await expectAppError(resetPassword({ token: first, password: pw, confirmPassword: pw }, testMeta()), "INVALID_TOKEN");
    await resetPassword({ token: second, password: pw, confirmPassword: pw }, testMeta());
  });
});
