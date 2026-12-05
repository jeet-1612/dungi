import { z } from "zod";

export const LISTING_PAGE_SIZE = 24;

export const LISTING_SORTS = ["featured", "newest", "price-low", "price-high", "discount"] as const;
export type ListingSort = (typeof LISTING_SORTS)[number];

export const SORT_LABELS: Record<ListingSort, string> = {
  featured: "Featured",
  newest: "Newest first",
  "price-low": "Price: Low to High",
  "price-high": "Price: High to Low",
  discount: "Highest discount",
};

const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const listingParamsSchema = z.object({
  q: z.preprocess(first, z.string().trim().max(100).catch("")).default(""),
  sort: z.preprocess(first, z.enum(LISTING_SORTS).catch("featured")).default("featured"),
  stock: z.preprocess(first, z.string().optional().catch(undefined)).transform((value) => value === "1"),
  page: z.preprocess(first, z.coerce.number().int().min(1).max(10_000).catch(1)).default(1),
});

export interface ListingParams {
  q: string;
  sort: ListingSort;
  inStockOnly: boolean;
  page: number;
}

/** Shop URL params, tolerant of junk: anything invalid falls back to its default. */
export function parseListingParams(raw: Record<string, string | string[] | undefined>): ListingParams {
  const parsed = listingParamsSchema.parse(raw);
  return { q: parsed.q, sort: parsed.sort, inStockOnly: parsed.stock, page: parsed.page };
}

/** Builds a listing URL, dropping defaults so links stay short and shareable. */
export function listingHref(pathname: string, params: Partial<ListingParams>): string {
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.sort && params.sort !== "featured") search.set("sort", params.sort);
  if (params.inStockOnly) search.set("stock", "1");
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `${pathname}?${query}` : pathname;
}
