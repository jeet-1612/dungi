"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { LISTING_SORTS, SORT_LABELS, listingHref, type ListingParams, type ListingSort } from "@/modules/storefront/listing-params";

/** "In stock only" toggle and sort menu. Changing either goes back to page 1. */
export function ListingControls({ basePath, params }: { basePath: string; params: ListingParams }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const go = (next: Partial<ListingParams>) =>
    startTransition(() => router.push(listingHref(basePath, { ...params, ...next, page: 1 }), { scroll: false }));

  return (
    <div className="flex flex-wrap items-center gap-3 sm:gap-4" aria-busy={pending}>
      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-foreground sm:text-[13px]">
        <input
          type="checkbox"
          checked={params.inStockOnly}
          onChange={(event) => go({ inStockOnly: event.target.checked })}
          className="size-4 rounded border-border accent-wine"
        />
        In stock only
      </label>
      <label className="sr-only" htmlFor="listing-sort">
        Sort products
      </label>
      <select
        id="listing-sort"
        value={params.sort}
        onChange={(event) => go({ sort: event.target.value as ListingSort })}
        className="h-9 rounded-md border border-border bg-white px-3 text-xs font-semibold text-foreground focus:border-wine focus:outline-none sm:text-[13px]"
      >
        {LISTING_SORTS.map((sort) => (
          <option key={sort} value={sort}>
            {sort === "featured" ? "Sort: Featured" : SORT_LABELS[sort]}
          </option>
        ))}
      </select>
    </div>
  );
}
