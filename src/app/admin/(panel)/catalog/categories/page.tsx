import { FolderTree, Plus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import {
  Badge,
  DataTable,
  EmptyState,
  FilterBar,
  FilterSearch,
  FilterSelect,
  Notice,
  PageHeader,
  Pagination,
  PrimaryLink,
} from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { categoryListQuerySchema } from "@/modules/catalog/category.schemas";
import { listCategories } from "@/modules/catalog/category.service";
import { CategoryRowActions } from "@/modules/catalog/components/category-row-actions";

export const metadata: Metadata = { title: "Categories" };

const NOTICES: Record<string, string> = { created: "Category created.", updated: "Changes saved." };

export default function CategoriesPage({ searchParams }: PageProps<"/admin/catalog/categories">) {
  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Organise products into collections shown in the website menu and homepage."
        actions={
          <PrimaryLink href="/admin/catalog/categories/new">
            <Plus className="size-4" /> Add category
          </PrimaryLink>
        }
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
        <CategoryList searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function CategoryList({ searchParams }: { searchParams: PageProps<"/admin/catalog/categories">["searchParams"] }) {
  await requirePermission("categories.manage");
  const raw = await searchParams;
  const query = categoryListQuerySchema.parse(raw);
  const { items, total, page, pageCount } = await listCategories(query);
  const saved = typeof raw.saved === "string" ? NOTICES[raw.saved] : undefined;

  return (
    <>
      {saved && <Notice>{saved}</Notice>}
      <FilterBar action="/admin/catalog/categories">
        <FilterSearch defaultValue={query.q} placeholder="Search by name or URL" />
        <FilterSelect
          name="status"
          label="Status"
          defaultValue={query.status}
          options={[
            { value: "all", label: "All" },
            { value: "active", label: "Active" },
            { value: "inactive", label: "Inactive" },
          ]}
        />
      </FilterBar>

      {items.length === 0 ? (
        <EmptyState icon={<FolderTree className="size-5" />} title={query.q || query.status !== "all" ? "No matching categories" : "No categories yet"}>
          {query.q || query.status !== "all" ? "Try a different search or filter." : "Add your first category to start organising products."}
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Name</th>
              <th>URL</th>
              <th className="text-right">Products</th>
              <th>Status</th>
              <th className="text-right">Order</th>
              <th className="text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((category) => (
              <tr key={category.id}>
                <td>
                  <p className="font-semibold text-foreground">{category.name}</p>
                  {category.parentName && <p className="text-xs text-muted-foreground">in {category.parentName}</p>}
                  {category.childCount > 0 && <p className="text-xs text-muted-foreground">{category.childCount} subcategor{category.childCount === 1 ? "y" : "ies"}</p>}
                </td>
                <td className="font-mono text-xs text-muted-foreground">/{category.slug}</td>
                <td className="text-right tabular-nums">{category.productCount}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {category.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                    {category.isFeatured && <Badge tone="gold">Featured</Badge>}
                  </div>
                </td>
                <td className="text-right tabular-nums text-muted-foreground">{category.sortOrder}</td>
                <td className="text-right">
                  <CategoryRowActions id={category.id} name={category.name} isActive={category.isActive} inUse={category.productCount > 0 || category.childCount > 0} />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination page={page} pageCount={pageCount} total={total} basePath="/admin/catalog/categories" params={{ q: query.q, status: query.status === "all" ? undefined : query.status }} />
    </>
  );
}
