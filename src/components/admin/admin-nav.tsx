"use client";

import { cn } from "cn";
import { Boxes, FolderTree, LayoutDashboard, Package, SlidersHorizontal, Warehouse, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface AdminNavItem {
  href: string;
  label: string;
  icon: "dashboard" | "products" | "categories" | "attributes" | "stock" | "warehouses";
  group: string;
}

const ICONS: Record<AdminNavItem["icon"], LucideIcon> = {
  dashboard: LayoutDashboard,
  products: Package,
  categories: FolderTree,
  attributes: SlidersHorizontal,
  stock: Boxes,
  warehouses: Warehouse,
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Sidebar on large screens, a scrollable tab strip on small ones. Items are pre-filtered by permission on the server. */
export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  const groups = [...new Set(items.map((item) => item.group))];

  return (
    <>
      <nav aria-label="Admin" className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-22 space-y-5">
          {groups.map((group) => (
            <div key={group}>
              <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.18em] text-muted-foreground uppercase">{group}</p>
              <ul className="space-y-0.5">
                {items
                  .filter((item) => item.group === group)
                  .map((item) => {
                    const Icon = ICONS[item.icon];
                    const active = isActive(pathname, item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                            active ? "bg-wine text-white shadow-sm" : "text-foreground/80 hover:bg-white hover:text-wine",
                          )}
                        >
                          <Icon className="size-4" aria-hidden />
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
      </nav>

      <nav aria-label="Admin" className="-mx-4 mb-4 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] lg:hidden">
        <ul className="flex gap-1">
          {items.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href} className="shrink-0">
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium whitespace-nowrap",
                    active ? "border-wine text-wine" : "border-transparent text-foreground/70",
                  )}
                >
                  <Icon className="size-4" aria-hidden />
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
