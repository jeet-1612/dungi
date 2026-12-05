import { ArrowRight } from "lucide-react";
import Link from "next/link";

export function SectionHeading({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: { href: string; label: string } }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 sm:mb-6">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.2em] text-gold">{eyebrow}</p>}
        <h2 className="font-heading text-2xl font-semibold text-wine sm:text-3xl">{title}</h2>
      </div>
      {action && (
        <Link href={action.href} className="group inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-wine hover:text-wine-light">
          {action.label}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}
    </div>
  );
}
