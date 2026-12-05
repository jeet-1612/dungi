import type { Metadata } from "next";

import { SITE } from "@/config/site";
import { getFeaturedProducts, getHeroBanners, getHomeCollections } from "@/modules/catalog/catalog.queries";
import { CollectionsGrid } from "@/modules/storefront/components/collections-grid";
import { FeaturedProducts } from "@/modules/storefront/components/featured-products";
import { HeroCarousel, type HeroSlide } from "@/modules/storefront/components/hero-carousel";
import { PromiseBanner } from "@/modules/storefront/components/promise-banner";
import { TrustStrip } from "@/modules/storefront/components/trust-strip";

export const metadata: Metadata = {
  title: { absolute: `${SITE.name} | Sarees, Kurtis, Suits & Ethnic Fashion` },
  description: SITE.description,
};

/** Shown when no hero banners are scheduled in the CMS: brand message only, no catalogue data. */
const BRAND_SLIDE: HeroSlide = {
  id: "brand",
  eyebrow: "New festive arrivals",
  title: (
    <>
      Look Good. <em className="font-heading text-gold-light italic">Feel Confident.</em>
    </>
  ),
  subtitle: "Explore premium sarees, kurtis and designer suits at honest, direct-store prices.",
  ctaLabel: "Shop the collection",
  href: "/shop",
};

export default async function HomePage() {
  const [banners, collections, products] = await Promise.all([getHeroBanners(), getHomeCollections(), getFeaturedProducts(8)]);

  const slides: HeroSlide[] = banners.length
    ? banners.map((banner) => ({
        id: banner.id,
        title: banner.title,
        subtitle: banner.subtitle,
        ctaLabel: banner.ctaLabel,
        href: banner.href,
        image: { src: banner.imageUrl, mobileSrc: banner.mobileImageUrl, alt: banner.altText },
      }))
    : [BRAND_SLIDE];

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 px-3 py-4 sm:gap-6 sm:px-4 sm:py-6 lg:px-6">
      <h1 className="sr-only">{SITE.name} – sarees, kurtis, suits and ethnic fashion</h1>
      <HeroCarousel slides={slides} />
      <TrustStrip />
      <CollectionsGrid categories={collections} />
      <FeaturedProducts products={products} />
      <PromiseBanner />
    </div>
  );
}
