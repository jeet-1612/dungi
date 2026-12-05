import { Banknote, ShieldCheck } from "lucide-react";
import { cacheLife } from "next/cache";
import Link from "next/link";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { BrandLogo } from "@/components/shared/brand-logo";
import { SITE } from "@/config/site";
import { whatsappUrl } from "@/lib/whatsapp";
import { getNavCategories } from "@/modules/catalog/catalog.queries";

async function CopyrightYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div className="min-w-0">
      <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-gold">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className="text-white/75 transition-colors hover:text-white">
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function SiteFooter() {
  const categories = await getNavCategories();
  const shopLinks = [{ href: "/shop", label: "All products" }, ...categories.slice(0, 6).map((c) => ({ href: `/category/${c.slug}`, label: c.name }))];
  const accountLinks = [
    { href: "/account", label: "My account" },
    { href: "/login", label: "Sign in" },
    { href: "/register", label: "Create an account" },
  ];

  return (
    <footer className="mt-12 bg-[#3d0820] text-white">
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr] lg:px-6">
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <div className="w-fit rounded-xl bg-white px-4 py-3">
            <BrandLogo className="w-40" sizes="160px" />
          </div>
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/75">{SITE.description}</p>
        </div>

        <FooterColumn title="Shop" links={shopLinks} />
        <FooterColumn title="Your account" links={accountLinks} />

        <div className="col-span-2 min-w-0 lg:col-span-1">
          <h2 className="text-xs font-bold uppercase tracking-[0.18em] text-gold">Talk to us</h2>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-2.5 rounded-lg bg-white/8 px-3 py-2.5 text-sm ring-1 ring-white/15 transition hover:bg-white/12"
          >
            <WhatsAppIcon className="size-5 text-[#25d366]" />
            <span>
              <span className="block text-xs text-white/60">WhatsApp</span>
              <span className="font-semibold">{SITE.whatsappDisplay}</span>
            </span>
          </a>
          <ul className="mt-5 space-y-2 text-sm text-white/75">
            <li className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-gold" /> Secure online payments
            </li>
            <li className="flex items-center gap-2">
              <Banknote className="size-4 text-gold" /> Cash on Delivery available
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-white/60 sm:flex-row lg:px-6">
          <p>
            © <CopyrightYear /> {SITE.name}. All rights reserved.
          </p>
          <p>
            {SITE.name} · Owned by {SITE.owner}
          </p>
        </div>
      </div>
    </footer>
  );
}
