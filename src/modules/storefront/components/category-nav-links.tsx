"use client";

import { cn } from "cn";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavLink = { href: string; label: string };

/** Highlights the link for the current page. */
export function CategoryNavLinks({ links }: { links: NavLink[] }) {
  return <CategoryNavList links={links} pathname={usePathname()} />;
}

/** The bar itself; pathname null renders no highlight (used while the URL is not known yet). */
export function CategoryNavList({ links, pathname }: { links: NavLink[]; pathname: string | null }) {
  return (
    <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 [scrollbar-width:none] lg:px-4 [&::-webkit-scrollbar]:hidden">
      {links.map((link) => {
        const active = pathname !== null && (pathname === link.href || (link.href !== "/shop" && pathname.startsWith(`${link.href}/`)));
        return (
          <li key={link.href} className="shrink-0">
            <Link
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center px-3 text-sm font-medium whitespace-nowrap text-foreground/80 transition-colors hover:text-wine",
                "after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-wine after:opacity-0 after:transition-opacity",
                active && "text-wine after:opacity-100",
              )}
            >
              {link.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
