import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getCategoryBySlug } from "@/modules/catalog/catalog.queries";
import { ProductListing, ProductListingSkeleton, type Crumb } from "@/modules/storefront/components/product-listing";
import { parseListingParams } from "@/modules/storefront/listing-params";

export async function generateMetadata({ params }: PageProps<"/category/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) return { title: "Category not found" };
  return {
    title: category.metaTitle || category.name,
    description: category.metaDescription || category.description || `Shop ${category.name} at Shree Collection.`,
    alternates: { canonical: `/category/${category.slug}` },
  };
}

export default function CategoryPage({ params, searchParams }: PageProps<"/category/[slug]">) {
  return (
    <Suspense fallback={<ProductListingSkeleton />}>
      <CategoryListing params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryListing({ params, searchParams }: Pick<PageProps<"/category/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  const category = await getCategoryBySlug(slug);
  if (!category) notFound();
  const listing = parseListingParams(await searchParams);

  const crumbs: Crumb[] = [{ href: "/", label: "Home" }, { href: "/shop", label: "Shop" }];
  if (category.parent) crumbs.push({ href: `/category/${category.parent.slug}`, label: category.parent.name });
  crumbs.push({ label: category.name });

  return (
    <ProductListing
      basePath={`/category/${category.slug}`}
      title={category.name}
      description={category.description}
      crumbs={crumbs}
      params={{ ...listing, q: "" }}
      categoryId={category.id}
      activeSlug={category.parent?.slug ?? category.slug}
      subCategories={category.children}
    />
  );
}
