import { AnnouncementBar } from "@/modules/storefront/components/announcement-bar";
import { CategoryNav } from "@/modules/storefront/components/category-nav";
import { SiteFooter } from "@/modules/storefront/components/site-footer";
import { SiteHeader } from "@/modules/storefront/components/site-header";
import { WhatsAppFab } from "@/modules/storefront/components/whatsapp-fab";

/** Public storefront shell: announcement bar, header, category bar, footer, WhatsApp button. */
export default function StoreLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2 focus:text-wine">
        Skip to content
      </a>
      <AnnouncementBar />
      <SiteHeader />
      <CategoryNav />
      <main id="main" className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <WhatsAppFab />
    </>
  );
}
