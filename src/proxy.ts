import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic redirect only: sends visitors WITHOUT a session cookie straight
 * to the right sign-in page. It is NOT a security boundary. Every protected
 * page, server action and route handler verifies the session and permissions
 * on the server (src/lib/rbac/authorize.ts).
 */
const SESSION_COOKIE = process.env.NODE_ENV === "production" ? "__Host-sid" : "sid";
const PUBLIC_ADMIN_PATHS = ["/admin/login"];

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  if (pathname.startsWith("/admin")) {
    if (PUBLIC_ADMIN_PATHS.includes(pathname)) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }

  const login = new URL("/login", request.url);
  login.searchParams.set("next", `${pathname}${search}`);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/admin/:path*", "/account/:path*"],
};
