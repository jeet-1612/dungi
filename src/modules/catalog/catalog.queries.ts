import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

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

/**
 * Featured products for the homepage: products flagged as featured first,
 * topped up with the newest published products.
 */
export async function getFeaturedProducts(limit = 8): Promise<ProductCardData[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAGS.products);

  const now = new Date();
  const published: Prisma.ProductWhereInput = { status: "ACTIVE", deletedAt: null, OR: [{ publishedAt: null }, { publishedAt: { lte: now } }] };
  const select = {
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
      where: { isActive: true, deletedAt: null },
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

  const featured = await db.product.findMany({
    where: { ...published, isFeatured: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    select,
    take: limit,
  });
  const rest =
    featured.length < limit
      ? await db.product.findMany({
          where: { ...published, isFeatured: false },
          orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
          select,
          take: limit - featured.length,
        })
      : [];

  return [...featured, ...rest]
    .filter((product) => product.variants.length > 0) // nothing to sell without a variant
    .map((product) => {
      const variant = product.variants[0]!;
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
    });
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
