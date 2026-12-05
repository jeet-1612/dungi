import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ProductListing, ProductListingSkeleton } from "@/modules/storefront/components/product-listing";
import { parseListingParams } from "@/modules/storefront/listing-params";

export const metadata: Metadata = {
  title: "Search",
  robots: { index: false, follow: true },
};

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <Suspense fallback={<ProductListingSkeleton />}>
      <SearchListing searchParams={searchParams} />
    </Suspense>
  );
}

async function SearchListing({ searchParams }: { searchParams: PageProps<"/search">["searchParams"] }) {
  const params = parseListingParams(await searchParams);
  if (!params.q) redirect("/shop");
  return (
    <ProductListing
      basePath="/search"
      title={`Results for “${params.q}”`}
      crumbs={[{ href: "/", label: "Home" }, { href: "/shop", label: "Shop" }, { label: "Search" }]}
      params={params}
    />
  );
}
