import { LogOut } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { AdminNav, type AdminNavItem } from "@/components/admin/admin-nav";
import { BrandLogo } from "@/components/shared/brand-logo";
import { Button } from "@/components/ui/button";
import { hasPermission } from "@/lib/rbac/access";
import { requireStaff, type StaffContext } from "@/lib/rbac/authorize";
import type { PermissionKey } from "@/lib/rbac/permissions";
import { logoutAction } from "@/modules/auth/auth.actions";

/**
 * Every page under /admin (except the sign-in steps) renders inside StaffGate,
 * which requires a fully signed-in staff member (password + 2FA). Pages still
 * check their own permissions; this layout only establishes identity.
 */
export default function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <Suspense fallback={<PanelSkeleton />}>
        <StaffGate>{children}</StaffGate>
      </Suspense>
    </div>
  );
}

async function StaffGate({ children }: { children: React.ReactNode }) {
  const staff = await requireStaff();
  const name = [staff.user.firstName, staff.user.lastName].filter(Boolean).join(" ") || staff.user.email;
  return (
    <>
      <header className="sticky top-0 z-20 border-b border-border bg-[#fffdfb] shadow-[0_2px_12px_rgba(53,35,43,0.07)]">
        <div className="mx-auto flex h-16 max-w-[1600px] items-center gap-4 px-4 sm:px-6">
          <Link href="/admin" aria-label="Store Studio home" className="shrink-0">
            <BrandLogo className="w-36" priority />
          </Link>
          <span className="hidden text-[10px] font-bold tracking-[0.22em] text-gold sm:inline">STORE STUDIO</span>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold leading-tight">{name}</p>
              <p className="text-xs text-muted-foreground">{staff.roles.map((role) => role.name).join(", ") || "No role assigned"}</p>
            </div>
            <form action={logoutAction}>
              <Button type="submit" variant="outline" size="sm" className="text-wine">
                <LogOut aria-hidden /> Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        <AdminNav items={navItemsFor(staff)} />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </>
  );
}

const NAV: (AdminNavItem & { permission: PermissionKey })[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard", group: "Overview", permission: "dashboard.view" },
  { href: "/admin/catalog/products", label: "Products", icon: "products", group: "Catalog", permission: "products.view" },
  { href: "/admin/catalog/categories", label: "Categories", icon: "categories", group: "Catalog", permission: "categories.manage" },
  { href: "/admin/catalog/attributes", label: "Sizes & attributes", icon: "attributes", group: "Catalog", permission: "attributes.manage" },
  { href: "/admin/inventory", label: "Stock", icon: "stock", group: "Inventory", permission: "inventory.view" },
  { href: "/admin/inventory/warehouses", label: "Warehouses", icon: "warehouses", group: "Inventory", permission: "warehouses.manage" },
];

/** Only modules the staff member may open (pages still enforce permissions themselves). */
function navItemsFor(staff: StaffContext): AdminNavItem[] {
  return NAV.filter((item) => hasPermission(staff, item.permission)).map(({ href, label, icon, group }) => ({ href, label, icon, group }));
}

function PanelSkeleton() {
  return (
    <div aria-hidden>
      <div className="h-16 border-b border-border bg-[#fffdfb]" />
      <div className="mx-auto max-w-[1600px] space-y-4 px-6 py-6">
        <div className="h-8 w-64 animate-pulse rounded bg-muted" />
        <div className="h-40 animate-pulse rounded-xl bg-muted" />
      </div>
    </div>
  );
}
