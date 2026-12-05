import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { getCategory, getCategoryOptions } from "@/modules/catalog/category.service";
import { CategoryForm } from "@/modules/catalog/components/category-form";

export const metadata: Metadata = { title: "Edit category" };

export default function EditCategoryPage({ params }: PageProps<"/admin/catalog/categories/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
      <EditCategory params={params} />
    </Suspense>
  );
}

async function EditCategory({ params }: { params: PageProps<"/admin/catalog/categories/[id]">["params"] }) {
  await requirePermission("categories.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [category, parentOptions] = await Promise.all([getCategory(id), getCategoryOptions()]);
  if (!category) notFound();

  return (
    <>
      <PageHeader eyebrow="Catalog" title={category.name} description={`/${category.slug}`} back={{ href: "/admin/catalog/categories", label: "All categories" }} />
      <CategoryForm
        parentOptions={parentOptions}
        initial={{
          id: category.id,
          name: category.name,
          slug: category.slug,
          parentId: category.parentId ?? "",
          description: category.description ?? "",
          sortOrder: category.sortOrder,
          isActive: category.isActive,
          isFeatured: category.isFeatured,
          metaTitle: category.metaTitle ?? "",
          metaDescription: category.metaDescription ?? "",
        }}
      />
    </>
  );
}
