import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Badge, Notice, PageHeader, Panel } from "@/components/admin/admin-ui";
import { cloudinaryConfigured } from "@/lib/env";
import { hasPermission } from "@/lib/rbac/access";
import { requirePermission } from "@/lib/rbac/authorize";
import { getVariantAxes } from "@/modules/catalog/attribute.service";
import { getCategoryOptions } from "@/modules/catalog/category.service";
import { ProductForm } from "@/modules/catalog/components/product-form";
import { ProductImages } from "@/modules/catalog/components/product-images";
import { ProductStatusActions } from "@/modules/catalog/components/product-status-actions";
import { VariantManager } from "@/modules/catalog/components/variant-manager";
import { getProductForEdit } from "@/modules/catalog/product.service";
import { StockAdjustForm } from "@/modules/inventory/components/stock-adjust-form";
import { getRecentMovements } from "@/modules/inventory/inventory.service";
import { getActiveWarehouses } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Edit product" };

const STATUS_BADGE = {
  ACTIVE: <Badge tone="green">Active</Badge>,
  DRAFT: <Badge tone="gold">Draft</Badge>,
  ARCHIVED: <Badge>Archived</Badge>,
} as const;

const MOVEMENT_LABEL: Record<string, string> = { RECEIVE: "Received", ADJUSTMENT: "Adjusted", SALE: "Sold", RETURN: "Returned", TRANSFER_IN: "Transfer in", TRANSFER_OUT: "Transfer out", RESERVE: "Reserved", RELEASE: "Released" };

const dateTime = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function EditProductPage({ params, searchParams }: PageProps<"/admin/catalog/products/[id]">) {
  return (
    <Suspense fallback={<div className="h-[32rem] animate-pulse rounded-xl bg-muted" />}>
      <EditProduct params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function EditProduct({ params, searchParams }: Pick<PageProps<"/admin/catalog/products/[id]">, "params" | "searchParams">) {
  const staff = await requirePermission("products.view");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [product, categoryOptions, axes, warehouses, movements, query] = await Promise.all([
    getProductForEdit(id),
    getCategoryOptions(),
    getVariantAxes(),
    getActiveWarehouses(),
    getRecentMovements(id),
    searchParams,
  ]);
  if (!product) notFound();

  const canEdit = hasPermission(staff, "products.edit");
  const canStock = hasPermission(staff, "inventory.manage");
  const primaryCategory = product.categories.find((link) => link.isPrimary)?.categoryId ?? product.categories[0]?.categoryId ?? "";
  const variantLabel = (variant: (typeof product.variants)[number]) => [variant.optionLabel || variant.name || "Standard", variant.sku].join(" · ");

  return (
    <>
      <PageHeader
        eyebrow="Catalog · Product"
        title={product.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {STATUS_BADGE[product.status]}
            {product.isFeatured && <Badge tone="wine">Featured</Badge>}
            <span className="font-mono text-xs">/{product.slug}</span>
          </span>
        }
        back={{ href: "/admin/catalog/products", label: "All products" }}
        actions={
          <ProductStatusActions
            id={product.id}
            name={product.name}
            archived={product.status === "ARCHIVED"}
            canArchive={hasPermission(staff, "products.delete")}
            canRestore={canEdit}
          />
        }
      />
      {query.saved === "created" && <Notice>Product created as {product.status === "ACTIVE" ? "active" : "a draft"}. Add sizes, stock and photos below.</Notice>}
      {!canEdit && <p className="mb-4 rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">You can view this product. Editing needs the “Edit products” permission.</p>}

      <div className="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-6">
          <VariantManager
            productId={product.id}
            canEdit={canEdit && product.status !== "ARCHIVED"}
            axes={axes.map((axis) => ({ id: axis.id, name: axis.name, values: axis.values.map((value) => ({ id: value.id, value: value.value })) }))}
            variants={product.variants.map((variant) => ({ ...variant, stock: variant.inventories.reduce((sum, row) => sum + row.onHand, 0) }))}
          />

          <Panel title="Stock" description="Pieces on hand per warehouse. Reserved pieces are held for open orders.">
            <div className="mb-4 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-sm [&_td]:px-3 [&_td]:py-2 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted-foreground [&_th]:uppercase">
                <thead className="border-b border-border bg-cream">
                  <tr>
                    <th>Variant</th>
                    {warehouses.map((warehouse) => (
                      <th key={warehouse.id} className="text-right">
                        {warehouse.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {product.variants.map((variant) => (
                    <tr key={variant.id} className="border-b border-border/70 last:border-0">
                      <td>{variantLabel(variant)}</td>
                      {warehouses.map((warehouse) => {
                        const row = variant.inventories.find((inventory) => inventory.warehouseId === warehouse.id);
                        const available = (row?.onHand ?? 0) - (row?.reserved ?? 0);
                        return (
                          <td key={warehouse.id} className="text-right tabular-nums">
                            <span className={available <= 0 ? "font-semibold text-destructive" : available <= (row?.lowStockThreshold ?? 5) ? "font-semibold text-[#8a6420]" : ""}>{row?.onHand ?? 0}</span>
                            {row && row.reserved > 0 && <span className="ml-1 text-xs text-muted-foreground">({row.reserved} reserved)</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {canStock && product.status !== "ARCHIVED" && (
              <StockAdjustForm variants={product.variants.map((variant) => ({ id: variant.id, label: variantLabel(variant) }))} warehouses={warehouses} />
            )}
            {movements.length > 0 && (
              <details className="mt-4 rounded-lg border border-border">
                <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-wine">Stock history (latest {movements.length})</summary>
                <ul className="divide-y divide-border text-sm">
                  {movements.map((movement) => (
                    <li key={movement.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2">
                      <span>
                        <span className={movement.quantity > 0 ? "font-semibold text-discount" : "font-semibold text-destructive"}>
                          {movement.quantity > 0 ? "+" : ""}
                          {movement.quantity}
                        </span>{" "}
                        {MOVEMENT_LABEL[movement.type] ?? movement.type} · <span className="font-mono text-xs">{movement.sku}</span> · {movement.warehouse}
                        {movement.note && <span className="text-muted-foreground"> · {movement.note}</span>}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        now {movement.onHandAfter} · {movement.by} · {dateTime.format(movement.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Panel>

          <fieldset disabled={!canEdit} className="min-w-0 disabled:opacity-90">
            <ProductForm
              categoryOptions={categoryOptions}
              initial={{
                id: product.id,
                name: product.name,
                slug: product.slug,
                shortDescription: product.shortDescription ?? "",
                description: product.description ?? "",
                categoryIds: product.categories.map((link) => link.categoryId),
                primaryCategoryId: primaryCategory,
                hsnCode: product.hsnCode ?? "",
                status: product.status as "DRAFT" | "ACTIVE" | "ARCHIVED",
                isFeatured: product.isFeatured,
                metaTitle: product.metaTitle ?? "",
                metaDescription: product.metaDescription ?? "",
              }}
            />
          </fieldset>
        </div>

        <div className="min-w-0 space-y-6">
          <ProductImages
            productName={product.name}
            canEdit={canEdit}
            uploadsEnabled={cloudinaryConfigured}
            images={product.images.map((image) => ({ id: image.id, url: image.url, altText: image.altText, isPrimary: image.isPrimary }))}
          />
        </div>
      </div>
    </>
  );
}
