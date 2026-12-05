import { Suspense } from "react";

import { getNavCategories } from "@/modules/catalog/catalog.queries";
import { CategoryNavLinks, CategoryNavList } from "@/modules/storefront/components/category-nav-links";

/** Category bar under the header. Scrolls inside itself on small screens (never the page). */
export async function CategoryNav() {
  const categories = await getNavCategories();
  const links = [{ href: "/shop", label: "All" }, ...categories.map((category) => ({ href: `/category/${category.slug}`, label: category.name }))];
  return (
    <nav aria-label="Categories" className="border-b border-border bg-cream">
      {/* The active highlight reads the URL, which is request-time data on dynamic routes. */}
      <Suspense fallback={<CategoryNavList links={links} pathname={null} />}>
        <CategoryNavLinks links={links} />
      </Suspense>
    </nav>
  );
}
