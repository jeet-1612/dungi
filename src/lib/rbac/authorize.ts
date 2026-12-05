import "server-only";

import { redirect } from "next/navigation";
import { cache } from "react";
import type { z } from "zod";

import { isRecentlyReauthenticated } from "@/lib/auth/session";
import { getCurrentSession, getRequestMeta } from "@/lib/auth/session-cookie";
import { AppError, toActionError, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { hasAllPermissions, loadUserAccess, type UserAccess } from "@/lib/rbac/access";
import { isSensitivePermission, type PermissionKey } from "@/lib/rbac/permissions";

/**
 * Server-side authorization. Every admin page, server action and route handler
 * goes through these helpers. Hiding UI is never treated as protection.
 */
export interface StaffContext extends UserAccess {
  sessionId: string;
  reauthenticatedAt: Date | null;
  user: { id: string; email: string; firstName: string | null; lastName: string | null };
}

/** Fully signed-in staff member (password + 2FA) for this request, or null. */
export const getStaffContext = cache(async (): Promise<StaffContext | null> => {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "STAFF" || !session.twoFactorVerified) return null;
  const access = await loadUserAccess(session.user.id);
  return {
    ...access,
    sessionId: session.sessionId,
    reauthenticatedAt: session.reauthenticatedAt,
    user: {
      id: session.user.id,
      email: session.user.email,
      firstName: session.user.firstName,
      lastName: session.user.lastName,
    },
  };
});

/** For admin pages: redirects to the right sign-in step when needed. */
export async function requireStaff(): Promise<StaffContext> {
  const context = await getStaffContext();
  if (context) return context;

  const session = await getCurrentSession();
  if (session?.user.type === "STAFF" && !session.twoFactorVerified) {
    redirect(session.user.twoFactorEnabled ? "/admin/two-factor" : "/admin/two-factor/setup");
  }
  redirect("/admin/login");
}

/** For admin pages: requires every listed permission, else shows the 403 page. */
export async function requirePermission(...permissions: PermissionKey[]): Promise<StaffContext> {
  const context = await requireStaff();
  if (!hasAllPermissions(context, permissions)) redirect("/admin/forbidden");
  return context;
}

/** For customer pages: requires a signed-in customer. */
export async function requireCustomer(nextPath = "/account") {
  const session = await getCurrentSession();
  if (!session || session.user.type !== "CUSTOMER") {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session;
}

interface StaffActionOptions<S extends z.ZodType> {
  permissions: readonly PermissionKey[];
  schema: S;
}

/**
 * Wraps an admin server action: authenticates, authorizes (including step-up
 * re-authentication for sensitive permissions), validates input with Zod and
 * converts failures into a safe ActionResult. The handler receives only
 * validated input and the verified staff context.
 */
export function staffAction<S extends z.ZodType, R>(
  options: StaffActionOptions<S>,
  handler: (input: z.infer<S>, context: StaffContext & { meta: Awaited<ReturnType<typeof getRequestMeta>> }) => Promise<R>,
): (input: unknown) => Promise<ActionResult<R>> {
  return async (input: unknown) => {
    try {
      const context = await getStaffContext();
      if (!context) throw new AppError("UNAUTHENTICATED", "Your session has expired. Please sign in again.");
      if (!hasAllPermissions(context, options.permissions)) {
        throw new AppError("FORBIDDEN", "You do not have permission to perform this action.");
      }
      if (options.permissions.some(isSensitivePermission) && !isRecentlyReauthenticated(context.reauthenticatedAt)) {
        throw new AppError("REAUTH_REQUIRED", "Please confirm your password to continue.");
      }

      const parsed = options.schema.safeParse(input);
      if (!parsed.success) {
        return { ok: false, code: "VALIDATION", message: "Please correct the highlighted fields.", fieldErrors: zodFieldErrors(parsed.error.issues) };
      }

      const data = await handler(parsed.data, { ...context, meta: await getRequestMeta() });
      return { ok: true, data };
    } catch (error) {
      return toActionError(error);
    }
  };
}
