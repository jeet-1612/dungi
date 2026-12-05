import { Heart, LayoutDashboard, Search, ShoppingBag, UserRound } from "lucide-react";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { BrandLogo } from "@/components/shared/brand-logo";
import { whatsappUrl } from "@/lib/whatsapp";
import { getHeaderCounts } from "@/modules/storefront/header-counts";

function SearchForm({ className }: { className?: string }) {
  return (
    <Form action="/search" role="search" className={className}>
      <label htmlFor="site-search" className="sr-only">
        Search products
      </label>
      <div className="flex h-11 w-full overflow-hidden rounded-lg border border-input bg-white focus-within:border-wine focus-within:ring-3 focus-within:ring-wine/15">
        <input
          id="site-search"
          name="q"
          type="search"
          placeholder="Search sarees, kurtis, suits or product code"
          className="min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-muted-foreground"
          maxLength={100}
        />
        <button type="submit" className="grid w-12 shrink-0 place-items-center bg-wine text-white transition-colors hover:bg-wine-light" aria-label="Search">
          <Search className="size-4.5" />
        </button>
      </div>
    </Form>
  );
}

function CountBadge({ value }: { value: number }) {
  if (value <= 0) return null;
  return (
    <span className="absolute -top-1.5 -right-1.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-wine px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white">
      {value > 99 ? "99+" : value}
    </span>
  );
}

function ActionLink({ href, label, icon: Icon, count = 0 }: { href: string; label: string; icon: typeof Heart; count?: number }) {
  return (
    <Link
      href={href}
      className="group flex flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-foreground transition-colors hover:text-wine"
      aria-label={count > 0 ? `${label} (${count})` : label}
    >
      <span className="relative">
        <Icon className="size-5.5" strokeWidth={1.75} />
        <CountBadge value={count} />
      </span>
      <span className="hidden text-[11px] font-medium lg:block">{label}</span>
    </Link>
  );
}

function HeaderActions({ wishlist = 0, cart = 0, signedIn = false, isStaff = false }: { wishlist?: number; cart?: number; signedIn?: boolean; isStaff?: boolean }) {
  return (
    <nav aria-label="Account" className="flex items-center gap-0.5 sm:gap-1.5">
      {isStaff ? (
        <ActionLink href="/admin" label="Dashboard" icon={LayoutDashboard} />
      ) : (
        <ActionLink href={signedIn ? "/account" : "/login"} label={signedIn ? "Account" : "Sign in"} icon={UserRound} />
      )}
      <ActionLink href="/account/wishlist" label="Wishlist" icon={Heart} count={wishlist} />
      <ActionLink href="/cart" label="Bag" icon={ShoppingBag} count={cart} />
    </nav>
  );
}

async function LiveHeaderActions() {
  const counts = await getHeaderCounts();
  return <HeaderActions {...counts} />;
}

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-white">
      <div className="mx-auto grid max-w-7xl grid-cols-[auto_1fr] items-center gap-x-4 gap-y-3 px-4 py-3 md:grid-cols-[auto_1fr_auto] md:gap-x-8 md:py-4 lg:px-6">
        <Link href="/" className="shrink-0" aria-label="SHREE COLLECTION home">
          <BrandLogo className="w-36 sm:w-44 lg:w-48" priority sizes="(min-width: 1024px) 192px, 176px" />
        </Link>

        <SearchForm className="order-last col-span-2 md:order-none md:col-span-1" />

        <div className="flex items-center justify-end gap-3">
          <Suspense fallback={<HeaderActions />}>
            <LiveHeaderActions />
          </Suspense>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden h-10 items-center gap-2 rounded-lg bg-whatsapp px-4 text-sm font-semibold text-white transition-colors hover:bg-whatsapp/90 xl:flex"
          >
            <WhatsAppIcon className="size-4.5" />
            Chat with us
          </a>
        </div>
      </div>
    </header>
  );
}
