import Image from "next/image";
import Link from "next/link";

import type { CategorySummary } from "@/modules/catalog/catalog.queries";
import { SectionHeading } from "@/modules/storefront/components/section-heading";

export function CollectionsGrid({ categories }: { categories: CategorySummary[] }) {
  if (categories.length === 0) return null;
  return (
    <section aria-labelledby="collections-heading" className="rounded-xl border border-border bg-white p-5 sm:p-7">
      <div id="collections-heading">
        <SectionHeading eyebrow="Shop by category" title="Top Collections" />
      </div>
      <ul className="grid grid-cols-3 gap-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-6">
        {categories.map((category) => (
          <li key={category.id} className="min-w-0">
            <Link
              href={`/category/${category.slug}`}
              className="group flex h-full flex-col items-center gap-3 rounded-xl border border-border bg-gradient-to-b from-white to-cream px-2 py-4 text-center transition hover:-translate-y-0.5 hover:border-gold/60 hover:shadow-[0_10px_24px_-16px_rgba(101,13,50,0.45)] sm:py-5"
            >
              <span className="relative grid size-16 place-items-center overflow-hidden rounded-full bg-blush ring-1 ring-gold/25 transition group-hover:ring-gold/60 sm:size-20">
                {category.imageUrl ? (
                  <Image src={category.imageUrl} alt="" fill sizes="80px" className="object-cover" />
                ) : (
                  <span className="font-heading text-2xl font-semibold text-wine sm:text-3xl" aria-hidden>
                    {category.name.charAt(0)}
                  </span>
                )}
              </span>
              <span className="line-clamp-2 text-[13px] leading-snug font-semibold text-foreground group-hover:text-wine sm:text-sm">{category.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
