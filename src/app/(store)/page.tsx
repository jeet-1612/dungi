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

/** Shown when no hero banners are scheduled in the CMS: brand messages with built-in artwork, no catalogue data. */
const BRAND_SLIDES: HeroSlide[] = [
  {
    id: "brand-sarees",
    art: "saree",
    eyebrow: "New festive arrivals",
    title: (
      <>
        Look Good. <em className="font-heading text-gold-light italic">Feel Confident.</em>
      </>
    ),
    subtitle: "Banarasi, silk and georgette sarees with rich zari borders, at honest, direct-store prices.",
    ctaLabel: "Shop sarees",
    href: "/category/sarees",
  },
  {
    id: "brand-kurtis",
    art: "kurti",
    eyebrow: "Everyday elegance",
    title: (
      <>
        Kurtis for <em className="font-heading text-gold-light italic">every day</em>
      </>
    ),
    subtitle: "Breathable cottons and printed rayons with hand-finished yokes. Office to evening, comfortably.",
    ctaLabel: "Explore kurtis",
    href: "/category/kurtis",
  },
  {
    id: "brand-suits",
    art: "suit",
    eyebrow: "Designer suit sets",
    title: (
      <>
        Graceful suits, <em className="font-heading text-gold-light italic">festive ready</em>
      </>
    ),
    subtitle: "Complete suit sets with matching dupattas, made for weddings, pujas and celebrations.",
    ctaLabel: "Shop suits",
    href: "/category/suits",
  },
  {
    id: "brand-accessories",
    art: "accessories",
    eyebrow: "Finishing touches",
    title: (
      <>
        Complete the <em className="font-heading text-gold-light italic">look</em>
      </>
    ),
    subtitle: "Potli bags, clutches and accessories to pair with your outfit. Cash on Delivery available.",
    ctaLabel: "Shop accessories",
    href: "/category/bags-and-accessories",
  },
];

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
    : BRAND_SLIDES;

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
