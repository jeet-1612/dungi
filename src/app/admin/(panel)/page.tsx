import { ShieldCheck } from "lucide-react";
import type { Metadata } from "next";

import { requireStaff } from "@/lib/rbac/authorize";
import { PERMISSIONS, type PermissionKey } from "@/lib/rbac/permissions";

export const metadata: Metadata = { title: "Store Studio", robots: { index: false, follow: false } };

/**
 * Staff landing page. Shows the signed-in staff member's effective access,
 * loaded from the database. Sales metrics and module navigation are added with
 * the admin dashboard (Phase 8).
 */
export default async function AdminHomePage() {
  const staff = await requireStaff();
  const byModule = new Map<string, PermissionKey[]>();
  for (const key of staff.permissions) {
    const group = PERMISSIONS[key].module;
    byModule.set(group, [...(byModule.get(group) ?? []), key]);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[10px] font-bold tracking-[0.22em] text-gold">STORE STUDIO</p>
        <h1 className="font-heading text-3xl font-semibold text-wine">Welcome, {staff.user.firstName ?? "team"}</h1>
        <p className="mt-1 flex items-center gap-1.5 text-sm text-discount">
          <ShieldCheck className="size-4" aria-hidden /> Signed in with two-factor authentication.
        </p>
      </div>

      <section className="rounded-xl border border-border bg-card p-5">
        <h2 className="font-heading text-lg font-semibold text-wine">Your access</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Roles: {staff.roles.map((role) => role.name).join(", ") || "none"}
          {staff.isSuperAdmin ? " · full access to every module" : ""}
        </p>
        {byModule.size === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No permissions are assigned to your account yet. Ask a Super Admin to assign you a role.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {[...byModule.entries()].map(([group, keys]) => (
              <div key={group} className="rounded-lg border border-border bg-muted/50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">{group}</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {keys.map((key) => (
                    <li key={key}>{PERMISSIONS[key].description}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
