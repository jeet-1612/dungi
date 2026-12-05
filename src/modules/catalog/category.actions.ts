"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { staffAction } from "@/lib/rbac/authorize";
import { echoValues, formDataToObject, resultToFormState, type FormState } from "@/lib/form-state";
import type { ActionResult } from "@/lib/errors";
import { CATALOG_TAGS } from "@/modules/catalog/catalog.queries";
import { categoryInputSchema } from "@/modules/catalog/category.schemas";
import { createCategory, deleteCategory, setCategoryActive, updateCategory } from "@/modules/catalog/category.service";

const PERMISSIONS = ["categories.manage"] as const;

function actorOf(context: { user: { id: string; email: string }; meta: { ipAddress: string; userAgent?: string | null } }) {
  return { id: context.user.id, email: context.user.email, ipAddress: context.meta.ipAddress, userAgent: context.meta.userAgent };
}

const save = staffAction(
  { permissions: PERMISSIONS, schema: categoryInputSchema.extend({ id: z.uuid().optional() }) },
  async ({ id, ...input }, context) => {
    const result = id ? await updateCategory(actorOf(context), id, input) : await createCategory(actorOf(context), input);
    updateTag(CATALOG_TAGS.categories);
    updateTag(CATALOG_TAGS.products); // product cards show category names
    return result;
  },
);

/** Create or edit form (useActionState). Redirects to the list on success. */
export async function saveCategoryAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await save(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  redirect(`/admin/catalog/categories?saved=${input.id ? "updated" : "created"}`);
}

const toggle = staffAction(
  { permissions: PERMISSIONS, schema: z.object({ id: z.uuid(), isActive: z.boolean() }) },
  async ({ id, isActive }, context) => {
    await setCategoryActive(actorOf(context), id, isActive);
    updateTag(CATALOG_TAGS.categories);
    updateTag(CATALOG_TAGS.products);
  },
);

export async function setCategoryActiveAction(id: string, isActive: boolean): Promise<ActionResult<void>> {
  return toggle({ id, isActive });
}

const remove = staffAction({ permissions: PERMISSIONS, schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await deleteCategory(actorOf(context), id);
  updateTag(CATALOG_TAGS.categories);
});

export async function deleteCategoryAction(id: string): Promise<ActionResult<void>> {
  return remove({ id });
}
