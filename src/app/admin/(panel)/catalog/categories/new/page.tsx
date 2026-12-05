import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { getCategoryOptions } from "@/modules/catalog/category.service";
import { CategoryForm } from "@/modules/catalog/components/category-form";

export const metadata: Metadata = { title: "Add category" };

export default function NewCategoryPage() {
  return (
    <>
      <PageHeader eyebrow="Catalog" title="Add category" back={{ href: "/admin/catalog/categories", label: "All categories" }} />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <NewCategory />
      </Suspense>
    </>
  );
}

async function NewCategory() {
  await requirePermission("categories.manage");
  const parentOptions = await getCategoryOptions();
  return (
    <CategoryForm
      parentOptions={parentOptions}
      initial={{ name: "", slug: "", parentId: "", description: "", sortOrder: 0, isActive: true, isFeatured: false, metaTitle: "", metaDescription: "" }}
    />
  );
}
