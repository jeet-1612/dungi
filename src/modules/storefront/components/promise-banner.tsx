import { ArrowUpRight, Flower2 } from "lucide-react";

import { SITE } from "@/config/site";
import { whatsappUrl } from "@/lib/whatsapp";

const POINTS = ["Affordable & budget friendly", "Trendy & premium collection", "Good quality fabric", "For every occasion & mood"];

export function PromiseBanner() {
  return (
    <section aria-labelledby="promise-heading" className="relative overflow-hidden rounded-xl border border-gold/30 bg-gradient-to-br from-cream via-white to-blush/70 p-6 sm:p-10">
      <Flower2 className="absolute -right-8 -bottom-10 size-48 text-gold/10 sm:size-64" strokeWidth={1} aria-hidden />
      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
        <span className="grid size-16 shrink-0 place-items-center rounded-full bg-white text-gold shadow-sm ring-1 ring-gold/30">
          <Flower2 className="size-8" strokeWidth={1.5} />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">The Shree Promise</p>
          <h2 id="promise-heading" className="mt-1 font-heading text-2xl font-semibold text-wine sm:text-3xl">
            {SITE.tagline.charAt(0).toUpperCase() + SITE.tagline.slice(1)}.
          </h2>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground">
            {POINTS.map((point) => (
              <li key={point} className="flex items-center gap-2">
                <span className="size-1.5 rounded-full bg-gold" aria-hidden />
                {point}
              </li>
            ))}
          </ul>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex items-center gap-1 border-b border-wine/40 pb-0.5 text-sm font-semibold text-wine hover:border-wine"
          >
            Have a question? Chat with us on WhatsApp
            <ArrowUpRight className="size-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
