import { Boxes } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Badge, DataTable, EmptyState, FilterBar, FilterSearch, FilterSelect, PageHeader, Pagination, SecondaryLink } from "@/components/admin/admin-ui";
import { hasPermission } from "@/lib/rbac/access";
import { requirePermission } from "@/lib/rbac/authorize";
import { stockListQuerySchema } from "@/modules/catalog/product.schemas";
import { StockAdjustForm } from "@/modules/inventory/components/stock-adjust-form";
import { listStock } from "@/modules/inventory/inventory.service";
import { getActiveWarehouses, listWarehouses } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Stock" };

export default function StockPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
      <Stock searchParams={searchParams} />
    </Suspense>
  );
}

async function Stock({ searchParams }: { searchParams: PageProps<"/admin/inventory">["searchParams"] }) {
  const staff = await requirePermission("inventory.view");
  const query = stockListQuerySchema.parse(await searchParams);
  const [{ warehouse, items, total, page, pageCount }, warehouses, active] = await Promise.all([listStock(query), listWarehouses(), getActiveWarehouses()]);
  const canAdjust = hasPermission(staff, "inventory.manage") && active.some((item) => item.id === warehouse?.id);

  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Stock"
        description={warehouse ? `Pieces per size in ${warehouse.name}. Available = on hand minus pieces reserved for open orders.` : "Track pieces per size and warehouse."}
        actions={hasPermission(staff, "warehouses.manage") && <SecondaryLink href="/admin/inventory/warehouses">Warehouses</SecondaryLink>}
      />
      {!warehouse ? (
        <EmptyState icon={<Boxes className="size-5" />} title="No warehouse yet">
          Add the place where you keep stock (your shop or store room) under{" "}
          <Link href="/admin/inventory/warehouses/new" className="font-semibold text-wine underline">
            Warehouses
          </Link>
          .
        </EmptyState>
      ) : (
        <>
          <FilterBar action="/admin/inventory">
            <FilterSearch defaultValue={query.q} placeholder="Search product or SKU" />
            {warehouses.length > 1 && (
              <FilterSelect name="warehouse" label="Warehouse" defaultValue={warehouse.id} options={warehouses.map((item) => ({ value: item.id, label: item.name }))} />
            )}
            <FilterSelect
              name="status"
              label="Show"
              defaultValue={query.status}
              options={[
                { value: "all", label: "All variants" },
                { value: "low", label: "Low stock" },
                { value: "out", label: "Out of stock" },
              ]}
            />
          </FilterBar>
          {items.length === 0 ? (
            <EmptyState icon={<Boxes className="size-5" />} title={query.q || query.status !== "all" ? "Nothing matches" : "No products yet"}>
              {query.q || query.status !== "all" ? "Try a different search or filter." : "Products appear here once they are added to the catalog."}
            </EmptyState>
          ) : (
            <DataTable>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>SKU</th>
                  <th className="text-right">On hand</th>
                  <th className="text-right">Reserved</th>
                  <th className="text-right">Available</th>
                  {canAdjust && <th>Adjust</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.variantId}>
                    <td>
                      <Link href={`/admin/catalog/products/${item.productId}`} className="font-semibold hover:text-wine">
                        {item.productName}
                      </Link>
                      {item.variantName && <span className="text-muted-foreground"> · {item.variantName}</span>}
                      {!item.isActive && (
                        <span className="ml-2">
                          <Badge>Inactive</Badge>
                        </span>
                      )}
                    </td>
                    <td className="font-mono text-xs">{item.sku}</td>
                    <td className="text-right tabular-nums">{item.onHand}</td>
                    <td className="text-right tabular-nums text-muted-foreground">{item.reserved}</td>
                    <td className="text-right tabular-nums">
                      {item.available <= 0 ? (
                        <Badge tone="red">Out</Badge>
                      ) : item.available <= item.threshold ? (
                        <Badge tone="gold">{item.available} low</Badge>
                      ) : (
                        <span className="font-semibold">{item.available}</span>
                      )}
                    </td>
                    {canAdjust && (
                      <td className="w-[1%] whitespace-nowrap">
                        <details className="group">
                          <summary className="cursor-pointer list-none text-sm font-semibold text-wine hover:underline">Adjust</summary>
                          <div className="mt-2 w-[min(80vw,26rem)] rounded-xl border border-gold/30 bg-cream/60 p-3 whitespace-normal">
                            <StockAdjustForm compact idPrefix={`s-${item.variantId.slice(0, 8)}`} variants={[{ id: item.variantId, label: item.sku }]} warehouses={active.filter((option) => option.id === warehouse.id)} />
                          </div>
                        </details>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </DataTable>
          )}
          <Pagination
            page={page}
            pageCount={pageCount}
            total={total}
            basePath="/admin/inventory"
            params={{ q: query.q, warehouse: query.warehouse, status: query.status === "all" ? undefined : query.status }}
          />
        </>
      )}
    </>
  );
}
