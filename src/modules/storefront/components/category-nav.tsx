import { getNavCategories } from "@/modules/catalog/catalog.queries";
import { CategoryNavLinks } from "@/modules/storefront/components/category-nav-links";

/** Category bar under the header. Scrolls inside itself on small screens (never the page). */
export async function CategoryNav() {
  const categories = await getNavCategories();
  const links = [{ href: "/shop", label: "All" }, ...categories.map((category) => ({ href: `/category/${category.slug}`, label: category.name }))];
  return (
    <nav aria-label="Categories" className="border-b border-border bg-cream">
      <CategoryNavLinks links={links} />
    </nav>
  );
}
