"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import QRCode from "qrcode";

import { writeAuditLog } from "@/lib/audit";
import {
  createSession,
  deleteSession,
  markSessionTwoFactorVerified,
  promoteToVerifiedStaffSession,
} from "@/lib/auth/session";
import { safeRedirectPath } from "@/lib/auth/redirect";
import { clearSessionCookie, getCurrentSession, getRequestMeta, setSessionCookie } from "@/lib/auth/session-cookie";
import { deliverEmail } from "@/lib/email/outbox";
import { AppError, toActionError, zodFieldErrors } from "@/lib/errors";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  twoFactorCodeSchema,
  verifyEmailSchema,
} from "@/modules/auth/auth.schemas";
import {
  authenticate,
  beginTwoFactorSetup,
  confirmTwoFactorSetup,
  registerCustomer,
  requestPasswordReset,
  resendEmailVerification,
  resetPassword,
  verifyEmail,
  verifyTwoFactorChallenge,
} from "@/modules/auth/auth.service";

/** State returned to forms via useActionState. Passwords are never echoed back. */
export type FormState =
  | {
      status: "error" | "success";
      message?: string;
      fieldErrors?: Record<string, string[]>;
      values?: Record<string, string>;
    }
  | undefined;

function readForm(formData: FormData, fields: readonly string[]): Record<string, string> {
  return Object.fromEntries(fields.map((field) => [field, String(formData.get(field) ?? "")]));
}

function errorState(error: unknown, values?: Record<string, string>): FormState {
  const result = toActionError(error);
  return { status: "error", message: result.message, fieldErrors: result.fieldErrors, values };
}

function sendAfterResponse(emailId: string | null) {
  if (emailId) after(() => deliverEmail(emailId).then(() => undefined));
}

// ---------------------------------------------------------------------------
// Storefront (customers)
// ---------------------------------------------------------------------------

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const raw = readForm(formData, ["firstName", "lastName", "email", "password", "confirmPassword"]);
  const values = { firstName: raw.firstName, lastName: raw.lastName, email: raw.email };
  const parsed = registerSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues), values };

  try {
    const meta = await getRequestMeta();
    const { userId, emailId } = await registerCustomer(parsed.data, meta);
    sendAfterResponse(emailId);
    await setSessionCookie(await createSession(userId, "customer", meta));
  } catch (error) {
    return errorState(error, values);
  }
  redirect("/account?welcome=1");
}

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const raw = readForm(formData, ["email", "password", "next"]);
  const values = { email: raw.email };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues), values };

  let destination: string;
  try {
    const meta = await getRequestMeta();
    const user = await authenticate(parsed.data, "ANY", meta);
    if (user.type === "STAFF") {
      // Staff signing in on the storefront continue to the admin 2FA step, then the dashboard.
      await setSessionCookie(await createSession(user.userId, "staff", meta));
      destination = user.twoFactorEnabled ? "/admin/two-factor" : "/admin/two-factor/setup";
    } else {
      await setSessionCookie(await createSession(user.userId, "customer", meta));
      destination = safeRedirectPath(raw.next, "/account");
    }
  } catch (error) {
    return errorState(error, values);
  }
  redirect(destination);
}

export async function logoutAction(): Promise<void> {
  const session = await getCurrentSession();
  if (session) {
    await deleteSession(session.sessionId);
    await writeAuditLog({
      actorId: session.user.id, actorEmail: session.user.email,
      actorType: session.user.type === "STAFF" ? "STAFF" : "CUSTOMER",
      category: "AUTH", action: "auth.logout", ...(await getRequestMeta()),
    });
  }
  await clearSessionCookie();
  redirect(session?.user.type === "STAFF" ? "/admin/login" : "/");
}

export async function forgotPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const raw = readForm(formData, ["email"]);
  const parsed = forgotPasswordSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", fieldErrors: zodFieldErrors(parsed.error.issues), values: raw };

  try {
    const { emailId } = await requestPasswordReset(parsed.data.email, await getRequestMeta());
    sendAfterResponse(emailId);
  } catch (error) {
    return errorState(error, raw);
  }
  // Identical response whether or not the account exists.
  return { status: "success", message: "If an account exists for that email, a reset link is on its way. It expires in 1 hour." };
}

export async function resetPasswordAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const raw = readForm(formData, ["token", "password", "confirmPassword"]);
  const parsed = resetPasswordSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues) };

  try {
    await resetPassword(parsed.data, await getRequestMeta());
    await clearSessionCookie();
  } catch (error) {
    return errorState(error);
  }
  redirect("/login?reset=1");
}

export async function verifyEmailAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = verifyEmailSchema.safeParse(readForm(formData, ["token"]));
  if (!parsed.success) return { status: "error", message: "This verification link is invalid." };
  try {
    await verifyEmail(parsed.data.token, await getRequestMeta());
  } catch (error) {
    return errorState(error);
  }
  return { status: "success", message: "Your email address is verified. Thank you!" };
}

export async function resendVerificationAction(): Promise<FormState> {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "CUSTOMER") return { status: "error", message: "Please sign in again." };
  try {
    const { emailId } = await resendEmailVerification(session.user.id);
    sendAfterResponse(emailId);
  } catch (error) {
    return errorState(error);
  }
  return { status: "success", message: "We have sent a new verification link to your email." };
}

// ---------------------------------------------------------------------------
// Admin (staff): password, then mandatory 2FA
// ---------------------------------------------------------------------------

export async function adminLoginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const raw = readForm(formData, ["email", "password"]);
  const values = { email: raw.email };
  const parsed = loginSchema.safeParse(raw);
  if (!parsed.success) return { status: "error", message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues), values };

  let twoFactorEnabled: boolean;
  try {
    const meta = await getRequestMeta();
    const user = await authenticate(parsed.data, "STAFF", meta);
    twoFactorEnabled = user.twoFactorEnabled;
    // Short-lived session that only unlocks the 2FA step.
    await setSessionCookie(await createSession(user.userId, "staff", meta));
  } catch (error) {
    return errorState(error, values);
  }
  redirect(twoFactorEnabled ? "/admin/two-factor" : "/admin/two-factor/setup");
}

/** Session that passed the password step but not yet 2FA. */
async function requirePendingStaffSession() {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "STAFF") throw new AppError("UNAUTHENTICATED", "Your sign-in has expired. Please start again.");
  return session;
}

export async function adminTwoFactorAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = twoFactorCodeSchema.safeParse(readForm(formData, ["code"]));
  if (!parsed.success) return { status: "error", fieldErrors: zodFieldErrors(parsed.error.issues) };

  try {
    const session = await requirePendingStaffSession();
    const meta = await getRequestMeta();
    await verifyTwoFactorChallenge(session.user.id, parsed.data.code, meta);
    await setSessionCookie(await promoteToVerifiedStaffSession(session.sessionId, meta));
  } catch (error) {
    return errorState(error);
  }
  redirect("/admin");
}

export type TwoFactorSetupState =
  | { status: "ready"; secret: string; qrDataUrl: string }
  | { status: "error"; message: string }
  | undefined;

export async function startTwoFactorSetupAction(): Promise<TwoFactorSetupState> {
  try {
    const session = await requirePendingStaffSession();
    if (session.user.twoFactorEnabled) throw new AppError("CONFLICT", "Two-factor authentication is already enabled.");
    const { secret, otpauthUri } = await beginTwoFactorSetup(session.user.id, session.user.email);
    const qrDataUrl = await QRCode.toDataURL(otpauthUri, { margin: 1, width: 220, color: { dark: "#2b1d23", light: "#ffffff" } });
    return { status: "ready", secret, qrDataUrl };
  } catch (error) {
    return { status: "error", message: toActionError(error).message };
  }
}

export type TwoFactorConfirmState =
  | { status: "done"; recoveryCodes: string[] }
  | { status: "error"; message: string; fieldErrors?: Record<string, string[]> }
  | undefined;

export async function confirmTwoFactorSetupAction(_previous: TwoFactorConfirmState, formData: FormData): Promise<TwoFactorConfirmState> {
  const parsed = twoFactorCodeSchema.safeParse(readForm(formData, ["code"]));
  if (!parsed.success) return { status: "error", message: "Enter the 6-digit code.", fieldErrors: zodFieldErrors(parsed.error.issues) };

  try {
    const session = await requirePendingStaffSession();
    const meta = await getRequestMeta();
    const { recoveryCodes } = await confirmTwoFactorSetup(session.user.id, parsed.data.code, meta);
    // Cookie is left unchanged here: changing it would re-render the page and
    // hide the recovery codes. The token is rotated in finishTwoFactorSetupAction.
    await markSessionTwoFactorVerified(session.sessionId);
    return { status: "done", recoveryCodes };
  } catch (error) {
    const result = toActionError(error);
    return { status: "error", message: result.message, fieldErrors: result.fieldErrors };
  }
}

/** After the recovery codes were shown: rotate to a fresh session token and enter the admin. */
export async function finishTwoFactorSetupAction(): Promise<void> {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "STAFF") redirect("/admin/login");
  if (!session.twoFactorVerified) redirect("/admin/two-factor");
  await setSessionCookie(await promoteToVerifiedStaffSession(session.sessionId, await getRequestMeta()));
  redirect("/admin");
}
