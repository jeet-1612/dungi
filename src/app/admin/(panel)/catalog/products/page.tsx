import { ImageIcon, Package, Plus } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";

import {
  Badge,
  DataTable,
  EmptyState,
  FilterBar,
  FilterSearch,
  FilterSelect,
  PageHeader,
  Pagination,
  PrimaryLink,
} from "@/components/admin/admin-ui";
import { formatINR } from "@/lib/format";
import { hasPermission } from "@/lib/rbac/access";
import { requirePermission } from "@/lib/rbac/authorize";
import { getCategoryOptions } from "@/modules/catalog/category.service";
import { productListQuerySchema } from "@/modules/catalog/product.schemas";
import { listProducts } from "@/modules/catalog/product.service";

export const metadata: Metadata = { title: "Products" };

const STATUS_BADGE = {
  ACTIVE: <Badge tone="green">Active</Badge>,
  DRAFT: <Badge tone="gold">Draft</Badge>,
  ARCHIVED: <Badge>Archived</Badge>,
} as const;

export default function ProductsPage({ searchParams }: PageProps<"/admin/catalog/products">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
      <ProductList searchParams={searchParams} />
    </Suspense>
  );
}

async function ProductList({ searchParams }: { searchParams: PageProps<"/admin/catalog/products">["searchParams"] }) {
  const staff = await requirePermission("products.view");
  const query = productListQuerySchema.parse(await searchParams);
  const [{ items, total, page, pageCount }, categories] = await Promise.all([listProducts(query), getCategoryOptions()]);
  const filtered = Boolean(query.q || query.category || query.status !== "all" || query.stock !== "all");

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Everything you sell: details, sizes, prices, stock and photos."
        actions={
          hasPermission(staff, "products.create") && (
            <PrimaryLink href="/admin/catalog/products/new">
              <Plus className="size-4" /> Add product
            </PrimaryLink>
          )
        }
      />
      <FilterBar action="/admin/catalog/products">
        <FilterSearch defaultValue={query.q} placeholder="Search name, URL or SKU" />
        <FilterSelect name="category" label="Category" defaultValue={query.category ?? ""} options={[{ value: "", label: "All categories" }, ...categories.map((category) => ({ value: category.id, label: category.label }))]} />
        <FilterSelect
          name="status"
          label="Status"
          defaultValue={query.status}
          options={[
            { value: "all", label: "All statuses" },
            { value: "ACTIVE", label: "Active" },
            { value: "DRAFT", label: "Draft" },
            { value: "ARCHIVED", label: "Archived" },
          ]}
        />
        <FilterSelect
          name="stock"
          label="Stock"
          defaultValue={query.stock}
          options={[
            { value: "all", label: "Any stock" },
            { value: "in", label: "In stock" },
            { value: "low", label: "Low stock" },
            { value: "out", label: "Out of stock" },
          ]}
        />
      </FilterBar>

      {items.length === 0 ? (
        <EmptyState icon={<Package className="size-5" />} title={filtered ? "No matching products" : "No products yet"}>
          {filtered ? "Try a different search or filter." : "Add your first product. You can save it as a draft and publish it when the photos are ready."}
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Product</th>
              <th>Category</th>
              <th className="text-right">Price</th>
              <th className="text-right">Stock</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {items.map((product) => (
              <tr key={product.id}>
                <td>
                  <Link href={`/admin/catalog/products/${product.id}`} className="group flex items-center gap-3">
                    <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-cream text-gold">
                      {product.imageUrl ? <Image src={product.imageUrl} alt="" fill sizes="48px" className="object-cover" /> : <ImageIcon className="size-4" aria-hidden />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-foreground group-hover:text-wine">{product.name}</span>
                      <span className="block truncate font-mono text-xs text-muted-foreground">
                        {product.skus.slice(0, 2).join(", ")}
                        {product.skus.length > 2 && ` +${product.skus.length - 2}`}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="text-muted-foreground">{product.categories.join(", ") || "—"}</td>
                <td className="text-right tabular-nums font-semibold">
                  {product.minPrice === product.maxPrice ? formatINR(product.minPrice) : `${formatINR(product.minPrice)} – ${formatINR(product.maxPrice)}`}
                </td>
                <td className="text-right tabular-nums">{product.stock > 0 ? product.stock : <span className="font-semibold text-destructive">Out</span>}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {STATUS_BADGE[product.status]}
                    {product.isFeatured && <Badge tone="wine">Featured</Badge>}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
      <Pagination
        page={page}
        pageCount={pageCount}
        total={total}
        basePath="/admin/catalog/products"
        params={{ q: query.q, category: query.category, status: query.status === "all" ? undefined : query.status, stock: query.stock === "all" ? undefined : query.stock }}
      />
    </>
  );
}
