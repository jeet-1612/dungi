import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { discountPercent } from "@/lib/format";
import type { ListingSort } from "@/modules/storefront/listing-params";

/**
 * Read-only storefront queries, cached with `use cache`. Admin mutations
 * (catalog module) invalidate them with updateTag(CATALOG_TAGS.*).
 * Every function returns plain serializable objects (no Prisma Decimal).
 */
export const CATALOG_TAGS = {
  categories: "catalog:categories",
  products: "catalog:products",
  banners: "marketing:banners",
} as const;

export interface CategorySummary {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

export interface ProductCardData {
  id: string;
  slug: string;
  name: string;
  categoryName: string | null;
  sku: string | null;
  price: number;
  compareAtPrice: number | null;
  inStock: boolean;
  image: { url: string; alt: string } | null;
}

export interface HeroBanner {
  id: string;
  title: string;
  subtitle: string | null;
  ctaLabel: string | null;
  href: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  altText: string;
}

const liveCategory = { isActive: true, deletedAt: null } as const;

/** Top-level active categories in display order (header navigation, footer). */
export async function getNavCategories(): Promise<CategorySummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.categories);

  return db.category.findMany({
    where: { ...liveCategory, parentId: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, imageUrl: true },
    take: 12,
  });
}

/** Categories for the "Top Collections" grid: featured ones, else all top-level. */
export async function getHomeCollections(limit = 8): Promise<CategorySummary[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.categories);

  const select = { id: true, name: true, slug: true, imageUrl: true } as const;
  const orderBy = [{ sortOrder: "asc" as const }, { name: "asc" as const }];
  const featured = await db.category.findMany({ where: { ...liveCategory, isFeatured: true }, orderBy, select, take: limit });
  if (featured.length > 0) return featured;
  return db.category.findMany({ where: { ...liveCategory, parentId: null }, orderBy, select, take: limit });
}

const publishedProduct = (): Prisma.ProductWhereInput => ({
  status: "ACTIVE",
  deletedAt: null,
  OR: [{ publishedAt: null }, { publishedAt: { lte: new Date() } }],
});

const liveVariant = { isActive: true, deletedAt: null } as const;

const cardSelect = {
  id: true,
  slug: true,
  name: true,
  inStock: true,
  categories: {
    where: { category: liveCategory },
    orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }],
    take: 1,
    select: { category: { select: { name: true } } },
  },
  variants: {
    where: liveVariant,
    orderBy: [{ isDefault: "desc" }, { position: "asc" }],
    take: 1,
    select: { sku: true, price: true, compareAtPrice: true },
  },
  images: {
    orderBy: [{ isPrimary: "desc" }, { position: "asc" }],
    take: 1,
    select: { url: true, altText: true },
  },
} satisfies Prisma.ProductSelect;

type CardRow = Prisma.ProductGetPayload<{ select: typeof cardSelect }>;

/** Card data from a product row; null when it has no sellable variant. */
function toCard(product: CardRow): ProductCardData | null {
  const variant = product.variants[0];
  if (!variant) return null; // nothing to sell without a variant
  const image = product.images[0];
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    categoryName: product.categories[0]?.category.name ?? null,
    sku: variant.sku,
    price: Number(variant.price),
    compareAtPrice: variant.compareAtPrice === null ? null : Number(variant.compareAtPrice),
    inStock: product.inStock,
    image: image ? { url: image.url, alt: image.altText ?? product.name } : null,
  };
}

/**
 * Featured products for the homepage: products flagged as featured first,
 * topped up with the newest published products.
 */
export async function getFeaturedProducts(limit = 8): Promise<ProductCardData[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.products);

  const published = publishedProduct();
  const orderBy = [{ publishedAt: "desc" as const }, { createdAt: "desc" as const }];
  const featured = await db.product.findMany({ where: { ...published, isFeatured: true }, orderBy, select: cardSelect, take: limit });
  const rest =
    featured.length < limit
      ? await db.product.findMany({ where: { ...published, isFeatured: false }, orderBy, select: cardSelect, take: limit - featured.length })
      : [];

  return [...featured, ...rest].map(toCard).filter((card) => card !== null);
}

// ---------------------------------------------------------------------------
// Shop / category / search listing
// ---------------------------------------------------------------------------

export interface CategoryPageData {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  parent: { name: string; slug: string } | null;
  children: { name: string; slug: string }[];
}

/** A live category by slug, with its live parent and sub-categories; null when hidden or missing. */
export async function getCategoryBySlug(slug: string): Promise<CategoryPageData | null> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.categories);

  const category = await db.category.findFirst({
    where: { ...liveCategory, slug },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      metaTitle: true,
      metaDescription: true,
      parent: { select: { name: true, slug: true, isActive: true, deletedAt: true } },
      children: { where: liveCategory, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { name: true, slug: true } },
    },
  });
  if (!category) return null;
  const { parent, ...rest } = category;
  return { ...rest, parent: parent && parent.isActive && !parent.deletedAt ? { name: parent.name, slug: parent.slug } : null };
}


export interface ListingQuery {
  categoryId?: string;
  q?: string;
  inStockOnly: boolean;
  sort: ListingSort;
  page: number;
  pageSize: number;
}

export interface ListingResult {
  products: ProductCardData[];
  total: number;
  page: number;
  pageCount: number;
}

/** Upper bound on products considered for one listing (a boutique catalogue is far smaller). */
const LISTING_SCAN_LIMIT = 5000;

/**
 * Published products for the shop, a category (including its sub-categories) or a search.
 * Sorting uses the same price the card shows (the main variant), so the order always
 * matches what the shopper sees.
 */
export async function getProductListing(query: ListingQuery): Promise<ListingResult> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.products, CATALOG_TAGS.categories);

  const filters: Prisma.ProductWhereInput[] = [publishedProduct()];
  if (query.inStockOnly) filters.push({ inStock: true });
  if (query.categoryId) filters.push({ categories: { some: { categoryId: { in: await categoryWithDescendants(query.categoryId) } } } });
  const q = query.q?.trim();
  if (q) {
    filters.push({
      OR: [
        { name: { contains: q } },
        { shortDescription: { contains: q } },
        { variants: { some: { ...liveVariant, sku: { contains: q } } } },
        { categories: { some: { category: { ...liveCategory, name: { contains: q } } } } },
      ],
    });
  }

  const rows = await db.product.findMany({
    where: { AND: filters },
    select: {
      id: true,
      isFeatured: true,
      inStock: true,
      publishedAt: true,
      createdAt: true,
      variants: { where: liveVariant, orderBy: [{ isDefault: "desc" }, { position: "asc" }], take: 1, select: { price: true, compareAtPrice: true } },
    },
    take: LISTING_SCAN_LIMIT,
  });

  const items = rows
    .filter((row) => row.variants.length > 0)
    .map((row) => {
      const price = Number(row.variants[0]!.price);
      const compareAt = row.variants[0]!.compareAtPrice === null ? null : Number(row.variants[0]!.compareAtPrice);
      return {
        id: row.id,
        featured: row.isFeatured,
        inStock: row.inStock,
        added: (row.publishedAt ?? row.createdAt).getTime(),
        price,
        off: discountPercent(price, compareAt) ?? 0,
      };
    });

  type Item = (typeof items)[number];
  const newest = (a: Item, b: Item) => b.added - a.added || a.id.localeCompare(b.id);
  const compare: Record<ListingSort, (a: Item, b: Item) => number> = {
    featured: (a, b) => Number(b.featured) - Number(a.featured) || Number(b.inStock) - Number(a.inStock) || newest(a, b),
    newest,
    "price-low": (a, b) => a.price - b.price || newest(a, b),
    "price-high": (a, b) => b.price - a.price || newest(a, b),
    discount: (a, b) => b.off - a.off || newest(a, b),
  };
  items.sort(compare[query.sort]);

  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / query.pageSize));
  const page = Math.min(Math.max(1, query.page), pageCount);
  const ids = items.slice((page - 1) * query.pageSize, page * query.pageSize).map((item) => item.id);

  const cards = ids.length ? await db.product.findMany({ where: { id: { in: ids } }, select: cardSelect }) : [];
  const byId = new Map(cards.map((card) => [card.id, card]));
  const products = ids
    .map((id) => byId.get(id))
    .filter((row) => row !== undefined)
    .map(toCard)
    .filter((card) => card !== null);

  return { products, total, page, pageCount };
}

/** The category id plus every live sub-category beneath it. */
async function categoryWithDescendants(categoryId: string): Promise<string[]> {
  const all = await db.category.findMany({ where: liveCategory, select: { id: true, parentId: true } });
  const ids = new Set([categoryId]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const category of all) {
      if (category.parentId && ids.has(category.parentId) && !ids.has(category.id)) {
        ids.add(category.id);
        grew = true;
      }
    }
  }
  return [...ids];
}

/** Active, in-schedule homepage hero banners. */
export async function getHeroBanners(): Promise<HeroBanner[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.banners);

  const now = new Date();
  const banners = await db.banner.findMany({
    where: {
      placement: "HOME_HERO",
      isActive: true,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    },
    orderBy: { sortOrder: "asc" },
    take: 6,
    select: { id: true, title: true, subtitle: true, ctaLabel: true, linkUrl: true, imageUrl: true, mobileImageUrl: true, altText: true },
  });
  return banners.map((banner) => ({
    id: banner.id,
    title: banner.title,
    subtitle: banner.subtitle,
    ctaLabel: banner.ctaLabel,
    href: banner.linkUrl,
    imageUrl: banner.imageUrl,
    mobileImageUrl: banner.mobileImageUrl,
    altText: banner.altText ?? banner.title,
  }));
}
