import Link from "next/link";
import type { ReactNode } from "react";

import { BrandLogo } from "@/components/shared/brand-logo";

/** Centred brand card used by every sign-in / account-recovery screen. */
export function AuthCard({
  eyebrow,
  title,
  description,
  children,
  wide = false,
  logoHref = "/",
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  wide?: boolean;
  logoHref?: string;
}) {
  return (
    <div className={wide ? "w-full max-w-lg" : "w-full max-w-md"}>
      <div className="mb-6 flex justify-center">
        <Link href={logoHref} aria-label="SHREE COLLECTION home">
          <BrandLogo priority className="w-52" />
        </Link>
      </div>
      <section className="rounded-xl border border-border bg-card px-6 py-7 shadow-[0_10px_28px_rgba(101,13,50,0.06)] sm:px-8">
        <p className="text-[10px] font-bold tracking-[0.22em] text-gold">{eyebrow}</p>
        <h1 className="mt-1 font-heading text-2xl font-semibold text-wine">{title}</h1>
        {description ? <div className="mt-2 text-sm text-muted-foreground">{description}</div> : null}
        <div className="mt-6">{children}</div>
      </section>
    </div>
  );
}

export function AuthFormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div className="space-y-4" aria-hidden>
      {Array.from({ length: fields }, (_, index) => (
        <div key={index} className="space-y-2">
          <div className="h-3 w-24 animate-pulse rounded bg-muted" />
          <div className="h-10 animate-pulse rounded-md bg-muted" />
        </div>
      ))}
      <div className="h-10 animate-pulse rounded-md bg-wine/20" />
    </div>
  );
}
