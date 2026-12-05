import { Flower2 } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { WhatsAppIcon } from "@/components/icons/whatsapp-icon";
import { env } from "@/lib/env";
import { discountPercent, formatINR } from "@/lib/format";
import { productEnquiryMessage, whatsappUrl } from "@/lib/whatsapp";
import type { ProductCardData } from "@/modules/catalog/catalog.queries";

export function ProductCard({ product }: { product: ProductCardData }) {
  const href = `/products/${product.slug}`;
  const off = discountPercent(product.price, product.compareAtPrice);
  const enquiry = whatsappUrl(productEnquiryMessage({ name: product.name, sku: product.sku, url: `${env.APP_URL}${href}` }));

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-white transition hover:shadow-[0_14px_30px_-20px_rgba(101,13,50,0.5)]">
      <Link href={href} className="relative block aspect-[4/5] overflow-hidden bg-gradient-to-b from-blush/70 to-blush" tabIndex={-1} aria-hidden>
        {product.image ? (
          <Image
            src={product.image.url}
            alt={product.image.alt}
            fill
            sizes="(min-width: 1280px) 300px, (min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : (
          <span className="absolute inset-0 grid place-items-center">
            <Flower2 className="size-12 text-wine/25" strokeWidth={1.25} />
          </span>
        )}
        <span className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {off && <span className="rounded bg-white px-1.5 py-0.5 text-[11px] font-bold text-discount shadow-sm">{off}% OFF</span>}
          {!product.inStock && <span className="rounded bg-foreground/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">Out of stock</span>}
        </span>
      </Link>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {product.categoryName && <p className="truncate text-[10px] font-bold uppercase tracking-[0.16em] text-gold">{product.categoryName}</p>}
        <h3 className="mt-1 line-clamp-2 text-sm leading-snug font-semibold text-foreground sm:text-[15px]">
          <Link href={href} className="hover:text-wine">
            {product.name}
          </Link>
        </h3>
        {product.sku && <p className="mt-1 truncate text-[11px] text-muted-foreground">Code: {product.sku}</p>}

        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-base font-bold text-foreground sm:text-lg">{formatINR(product.price)}</span>
          {off && (
            <>
              <span className="text-xs text-muted-foreground line-through">{formatINR(product.compareAtPrice!)}</span>
              <span className="text-xs font-semibold text-discount">{off}% off</span>
            </>
          )}
        </p>

        <div className="mt-auto grid grid-cols-1 gap-2 pt-3 sm:grid-cols-2">
          <Link
            href={href}
            className="flex h-9 items-center justify-center rounded-lg border border-wine px-2 text-xs font-semibold text-wine transition-colors hover:bg-wine hover:text-white sm:text-[13px]"
          >
            View details
          </Link>
          <a
            href={enquiry}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ask about ${product.name} on WhatsApp`}
            className="flex h-9 items-center justify-center gap-1.5 rounded-lg bg-whatsapp px-2 text-xs font-semibold text-white transition-colors hover:bg-whatsapp/90 sm:text-[13px]"
          >
            <WhatsAppIcon className="size-4" />
            Ask
          </a>
        </div>
      </div>
    </article>
  );
}
