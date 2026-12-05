import { cn } from "cn";
import { ChevronLeft, ChevronRight, Flower2 } from "lucide-react";
import Link from "next/link";

import { getNavCategories, getProductListing } from "@/modules/catalog/catalog.queries";
import { ListingControls } from "@/modules/storefront/components/listing-controls";
import { ProductCard } from "@/modules/storefront/components/product-card";
import { LISTING_PAGE_SIZE, listingHref, type ListingParams } from "@/modules/storefront/listing-params";

export interface Crumb {
  href?: string;
  label: string;
}

interface ProductListingProps {
  /** Path this listing lives at; sort, stock and page links stay on it. */
  basePath: string;
  title: string;
  description?: string | null;
  crumbs: Crumb[];
  params: ListingParams;
  /** Limit to this category and its sub-categories. */
  categoryId?: string;
  /** Slug of the category pill to highlight; omit for "All". */
  activeSlug?: string;
  /** Sub-categories shown under the title on a category page. */
  subCategories?: { name: string; slug: string }[];
}

/** Shop, category and search pages: heading, category pills, sort/stock controls, grid and pagination. */
export async function ProductListing({ basePath, title, description, crumbs, params, categoryId, activeSlug, subCategories }: ProductListingProps) {
  const [{ products, total, page, pageCount }, categories] = await Promise.all([
    getProductListing({ categoryId, q: params.q, inStockOnly: params.inStockOnly, sort: params.sort, page: params.page, pageSize: LISTING_PAGE_SIZE }),
    getNavCategories(),
  ]);

  // Pills keep the shopper's sort and stock filter when switching category.
  const keep = { sort: params.sort, inStockOnly: params.inStockOnly };
  const pills = [
    { key: "all", label: "All", href: listingHref("/shop", keep), active: !activeSlug && !params.q },
    ...categories.map((category) => ({
      key: category.slug,
      label: category.name,
      href: listingHref(`/category/${category.slug}`, keep),
      active: category.slug === activeSlug,
    })),
  ];
  const filtered = params.q || params.inStockOnly;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-3 py-4 sm:px-4 sm:py-6 lg:px-6">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          {crumbs.map((crumb, index) => (
            <li key={`${crumb.label}-${index}`} className="flex items-center gap-1.5">
              {index > 0 && <ChevronRight className="size-3" aria-hidden />}
              {crumb.href ? (
                <Link href={crumb.href} className="hover:text-wine">
                  {crumb.label}
                </Link>
              ) : (
                <span aria-current="page" className="font-medium text-foreground">
                  {crumb.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      </nav>

      <section aria-labelledby="listing-heading" className="rounded-xl border border-border bg-white p-4 sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-blush pb-4">
          <div className="min-w-0">
            <h1 id="listing-heading" className="font-heading text-2xl font-semibold text-wine sm:text-3xl">
              {title}
            </h1>
            {description && <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>}
            <p className="mt-1 text-xs font-semibold text-muted-foreground" aria-live="polite">
              {total} {total === 1 ? "item" : "items"}
            </p>
          </div>
          <ListingControls basePath={basePath} params={params} />
        </div>

        {subCategories && subCategories.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label="Sub-categories">
            {subCategories.map((sub) => (
              <li key={sub.slug}>
                <Link
                  href={listingHref(`/category/${sub.slug}`, keep)}
                  className="inline-flex rounded-md border border-gold/40 bg-cream px-3 py-1.5 text-xs font-semibold text-wine hover:border-wine"
                >
                  {sub.name}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <ul className="my-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:mb-5 sm:flex-wrap sm:overflow-visible [&::-webkit-scrollbar]:hidden" aria-label="Filter by category">
          {pills.map((pill) => (
            <li key={pill.key} className="shrink-0">
              <Link
                href={pill.href}
                aria-current={pill.active ? "page" : undefined}
                className={cn(
                  "inline-flex rounded-full border px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors",
                  pill.active ? "border-wine bg-wine text-white" : "border-border bg-cream text-foreground/70 hover:border-wine hover:bg-wine hover:text-white",
                )}
              >
                {pill.label}
              </Link>
            </li>
          ))}
        </ul>

        {products.length > 0 ? (
          <ul className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
            {products.map((product) => (
              <li key={product.id} className="flex min-w-0">
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 py-14 text-center">
            <Flower2 className="size-10 text-gold" strokeWidth={1.25} aria-hidden />
            <p className="font-heading text-2xl text-wine">{filtered ? "No matching styles found" : "New styles coming soon"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {filtered ? "Try clearing your search or switching to another category." : "We are adding products to this collection. Please check back shortly."}
            </p>
            <Link href="/shop" className="mt-3 inline-flex h-10 items-center rounded-md bg-wine px-5 text-xs font-semibold text-white hover:bg-wine-light">
              View all products
            </Link>
          </div>
        )}

        {pageCount > 1 && (
          <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-2 text-sm">
            <PageLink href={page > 1 ? listingHref(basePath, { ...params, page: page - 1 }) : undefined} label="Previous page">
              <ChevronLeft className="size-4" />
            </PageLink>
            <span className="px-2 text-muted-foreground">
              Page <span className="font-semibold text-foreground">{page}</span> of {pageCount}
            </span>
            <PageLink href={page < pageCount ? listingHref(basePath, { ...params, page: page + 1 }) : undefined} label="Next page">
              <ChevronRight className="size-4" />
            </PageLink>
          </nav>
        )}
      </section>
    </div>
  );
}

function PageLink({ href, label, children }: { href?: string; label: string; children: React.ReactNode }) {
  const className = "grid size-9 place-items-center rounded-md border border-border";
  if (!href)
    return (
      <span className={cn(className, "text-muted-foreground/40")} aria-disabled="true" aria-label={label}>
        {children}
      </span>
    );
  return (
    <Link href={href} aria-label={label} className={cn(className, "text-wine hover:border-wine hover:bg-blush")}>
      {children}
    </Link>
  );
}

/** Placeholder while the listing loads. */
export function ProductListingSkeleton() {
  return (
    <div className="mx-auto max-w-7xl px-3 py-4 sm:px-4 sm:py-6 lg:px-6" aria-hidden>
      <div className="mb-4 h-4 w-40 animate-pulse rounded bg-muted" />
      <div className="rounded-xl border border-border bg-white p-4 sm:p-7">
        <div className="h-8 w-56 animate-pulse rounded bg-muted" />
        <div className="mt-5 flex gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-7 w-20 animate-pulse rounded-full bg-muted" />
          ))}
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="aspect-[4/6] animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    </div>
  );
}
