"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { actorFrom } from "@/lib/actor";
import type { ActionResult } from "@/lib/errors";
import { echoValues, formDataToObject, resultToFormState, type FormState } from "@/lib/form-state";
import { staffAction } from "@/lib/rbac/authorize";
import { CATALOG_TAGS } from "@/modules/catalog/catalog.queries";
import { moveImage, removeImage, setPrimaryImage, updateImageAlt } from "@/modules/catalog/product-image.service";
import {
  extractOptions,
  productCreateSchema,
  productDetailsSchema,
  sizeSetSchema,
  stockAdjustmentSchema,
  variantInputSchema,
} from "@/modules/catalog/product.schemas";
import {
  addVariant,
  archiveProduct,
  createProduct,
  createSizeSet,
  deleteVariant,
  restoreProduct,
  updateProductDetails,
  updateVariant,
} from "@/modules/catalog/product.service";
import { adjustStock } from "@/modules/inventory/inventory.service";

/** Every product change can affect product cards and listings on the website. */
function productsChanged() {
  updateTag(CATALOG_TAGS.products);
}

// ---------------------------------------------------------------------------
// Product details
// ---------------------------------------------------------------------------

const create = staffAction({ permissions: ["products.create"], schema: productCreateSchema }, async (input, context) => {
  const result = await createProduct(actorFrom(context), input);
  productsChanged();
  return result;
});

export async function createProductAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await create(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  redirect(`/admin/catalog/products/${result.data!.id}?saved=created`);
}

const saveDetails = staffAction(
  { permissions: ["products.edit"], schema: productDetailsSchema.extend({ id: z.uuid() }) },
  async ({ id, ...input }, context) => {
    await updateProductDetails(actorFrom(context), id, input);
    productsChanged();
  },
);

export async function updateProductDetailsAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await saveDetails(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: "Product details saved." };
}

const archive = staffAction({ permissions: ["products.delete"], schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await archiveProduct(actorFrom(context), id);
  productsChanged();
});

export async function archiveProductAction(id: string): Promise<ActionResult<void>> {
  return archive({ id });
}

const restore = staffAction({ permissions: ["products.edit"], schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await restoreProduct(actorFrom(context), id);
  productsChanged();
});

export async function restoreProductAction(id: string): Promise<ActionResult<void>> {
  return restore({ id });
}

// ---------------------------------------------------------------------------
// Variants, sizes and prices
// ---------------------------------------------------------------------------

/** Variant forms send options as "option:<attributeId>" fields. */
function variantPayload(input: Record<string, string | string[]>) {
  return { ...input, options: extractOptions(input) };
}

const addVariantStaff = staffAction(
  { permissions: ["products.edit"], schema: variantInputSchema.and(z.object({ productId: z.uuid() })) },
  async ({ productId, ...input }, context) => {
    await addVariant(actorFrom(context), productId, input);
    productsChanged();
  },
);

export async function addVariantAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await addVariantStaff(variantPayload(input));
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: "Variant added." };
}

const updateVariantStaff = staffAction(
  { permissions: ["products.edit"], schema: variantInputSchema.and(z.object({ variantId: z.uuid() })) },
  async ({ variantId, ...input }, context) => {
    await updateVariant(actorFrom(context), variantId, input);
    productsChanged();
  },
);

export async function updateVariantAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await updateVariantStaff(variantPayload(input));
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: "Variant saved." };
}

const removeVariant = staffAction({ permissions: ["products.edit"], schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await deleteVariant(actorFrom(context), id);
  productsChanged();
});

export async function deleteVariantAction(id: string): Promise<ActionResult<void>> {
  return removeVariant({ id });
}

const sizeSet = staffAction(
  { permissions: ["products.edit"], schema: sizeSetSchema.and(z.object({ productId: z.uuid() })) },
  async ({ productId, ...input }, context) => {
    const result = await createSizeSet(actorFrom(context), productId, input);
    productsChanged();
    return result;
  },
);

export async function createSizeSetAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await sizeSet(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  const { created, skipped } = result.data!;
  const message = `${created} variant${created === 1 ? "" : "s"} created.${skipped ? ` ${skipped} already existed and ${skipped === 1 ? "was" : "were"} skipped.` : ""}`;
  return { status: "success", message };
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

const stock = staffAction({ permissions: ["inventory.manage"], schema: stockAdjustmentSchema }, async (input, context) => {
  const result = await adjustStock(actorFrom(context), input);
  productsChanged(); // in-stock badges on the website
  return result;
});

export async function adjustStockAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await stock(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: result.data!.changed ? `Stock updated: ${result.data!.onHand} on hand.` : "No change: stock was already at that level." };
}

// ---------------------------------------------------------------------------
// Photos (uploading is added with Cloudinary)
// ---------------------------------------------------------------------------

const imageId = z.object({ id: z.uuid() });

const primary = staffAction({ permissions: ["products.edit"], schema: imageId }, async ({ id }, context) => {
  await setPrimaryImage(actorFrom(context), id);
  productsChanged();
});
export async function setPrimaryImageAction(id: string): Promise<ActionResult<void>> {
  return primary({ id });
}

const move = staffAction({ permissions: ["products.edit"], schema: imageId.extend({ direction: z.enum(["up", "down"]) }) }, async ({ id, direction }, context) => {
  await moveImage(actorFrom(context), id, direction);
  productsChanged();
});
export async function moveImageAction(id: string, direction: "up" | "down"): Promise<ActionResult<void>> {
  return move({ id, direction });
}

const alt = staffAction(
  { permissions: ["products.edit"], schema: imageId.extend({ altText: z.string().trim().max(255).transform((value) => value || null) }) },
  async ({ id, altText }, context) => {
    await updateImageAlt(actorFrom(context), id, altText);
    productsChanged();
  },
);
export async function updateImageAltAction(id: string, altText: string): Promise<ActionResult<void>> {
  return alt({ id, altText });
}

const removePhoto = staffAction({ permissions: ["products.edit"], schema: imageId }, async ({ id }, context) => {
  await removeImage(actorFrom(context), id);
  productsChanged();
});
export async function removeImageAction(id: string): Promise<ActionResult<void>> {
  return removePhoto({ id });
}
