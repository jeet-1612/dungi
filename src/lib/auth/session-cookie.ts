import "server-only";

import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { cache } from "react";

import { validateSessionToken, type CreatedSession, type SessionMeta } from "@/lib/auth/session";
import { env } from "@/lib/env";

/**
 * `__Host-` cookies must be Secure, host-only and Path=/, which blocks
 * subdomain and path tricks. Browsers only allow Secure cookies over HTTPS,
 * so development on http://localhost uses a plain name.
 */
export const SESSION_COOKIE = env.NODE_ENV === "production" ? "__Host-sid" : "sid";

export async function setSessionCookie(session: CreatedSession): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * Current session for this request (deduplicated per request with React cache).
 * Reads cookies, so callers must render inside a <Suspense> boundary.
 */
export const getCurrentSession = cache(async () => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  // Validation compares against the current time and may update the session,
  // so it must run at request time, never during a (runtime) prefetch render.
  await connection();
  return validateSessionToken(token);
});

/** Client IP and user agent for audit logs and rate limiting. */
export async function getRequestMeta(): Promise<SessionMeta & { ipAddress: string }> {
  const h = await headers();
  // Behind Nginx the real client IP arrives in X-Real-IP / X-Forwarded-For
  // (Nginx overwrites these, so they cannot be spoofed by the client).
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ipAddress = (h.get("x-real-ip") ?? forwarded ?? "unknown").slice(0, 45);
  return { ipAddress, userAgent: h.get("user-agent")?.slice(0, 500) ?? null };
}
