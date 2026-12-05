import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { getCategoryOptions } from "@/modules/catalog/category.service";
import { ProductForm } from "@/modules/catalog/components/product-form";
import { getActiveWarehouses } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Add product" };

export default function NewProductPage() {
  return (
    <>
      <PageHeader eyebrow="Catalog" title="Add product" description="Sizes, more prices and photos are added on the next screen." back={{ href: "/admin/catalog/products", label: "All products" }} />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <NewProduct />
      </Suspense>
    </>
  );
}

async function NewProduct() {
  await requirePermission("products.create");
  const [categoryOptions, warehouses] = await Promise.all([getCategoryOptions(), getActiveWarehouses()]);
  return (
    <ProductForm
      categoryOptions={categoryOptions}
      hasWarehouse={warehouses.some((warehouse) => warehouse.isDefault)}
      initial={{ name: "", slug: "", shortDescription: "", description: "", categoryIds: [], primaryCategoryId: "", hsnCode: "", status: "DRAFT", isFeatured: false, metaTitle: "", metaDescription: "" }}
    />
  );
}
