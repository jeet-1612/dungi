import { Sparkles } from "lucide-react";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { whatsappUrl } from "@/lib/whatsapp";
import type { ProductCardData } from "@/modules/catalog/catalog.queries";
import { ProductCard } from "@/modules/storefront/components/product-card";
import { SectionHeading } from "@/modules/storefront/components/section-heading";

export function FeaturedProducts({ products }: { products: ProductCardData[] }) {
  return (
    <section aria-labelledby="featured-heading" className="rounded-xl border border-border bg-white p-4 sm:p-7">
      <div id="featured-heading">
        <SectionHeading eyebrow="Handpicked for you" title="Featured Products" action={products.length > 0 ? { href: "/shop", label: "View all" } : undefined} />
      </div>

      {products.length > 0 ? (
        <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <li key={product.id} className="flex min-w-0">
              <ProductCard product={product} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-gold/40 bg-cream px-6 py-12 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-blush text-wine">
            <Sparkles className="size-5" />
          </span>
          <p className="font-heading text-xl font-semibold text-wine">New arrivals are on their way</p>
          <p className="max-w-sm text-sm text-muted-foreground">Our latest collection is being photographed. Message us to hear about it first.</p>
          <a
            href={whatsappUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-flex h-10 items-center gap-2 rounded-lg bg-whatsapp px-4 text-sm font-semibold text-white hover:bg-whatsapp/90"
          >
            <WhatsAppIcon className="size-4" />
            Ask on WhatsApp
          </a>
        </div>
      )}
    </section>
  );
}
