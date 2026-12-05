import type { Metadata } from "next";
import { Suspense } from "react";

import { ProductListing, ProductListingSkeleton } from "@/modules/storefront/components/product-listing";
import { parseListingParams } from "@/modules/storefront/listing-params";

export const metadata: Metadata = {
  title: "Shop all products",
  description: "Browse every saree, kurti, suit and accessory at Shree Collection.",
  alternates: { canonical: "/shop" },
};

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <Suspense fallback={<ProductListingSkeleton />}>
      <ShopListing searchParams={searchParams} />
    </Suspense>
  );
}

async function ShopListing({ searchParams }: { searchParams: PageProps<"/shop">["searchParams"] }) {
  const params = parseListingParams(await searchParams);
  return <ProductListing basePath="/shop" title="All Products" crumbs={[{ href: "/", label: "Home" }, { label: "Shop" }]} params={{ ...params, q: "" }} />;
}
