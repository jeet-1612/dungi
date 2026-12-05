import { z } from "zod";

import { checkbox, intInRange, moneyString, optionalMoneyString, optionalSlug, optionalText, requiredText } from "@/lib/validation";

/** FormData gives one string or several; normalise to a de-duplicated array without blanks. */
const idList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((value) => [...new Set((Array.isArray(value) ? value : value ? [value] : []).map((item) => item.trim()).filter(Boolean))])
  .pipe(z.array(z.uuid("Invalid selection")));

export const skuSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(1, "Enter a SKU / product code")
  .max(64, "Use at most 64 characters")
  .regex(/^[A-Z0-9][A-Z0-9._/-]*$/, "Use letters, numbers, - _ . or /");

const hsnCode = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || null)
  .refine((value) => value === null || /^\d{4}(\d{2}){0,2}$/.test(value), "HSN codes have 4, 6 or 8 digits");

const priceFields = {
  price: moneyString.refine((value) => Number(value) > 0, "Enter a selling price above 0"),
  compareAtPrice: optionalMoneyString,
  costPrice: optionalMoneyString,
  weightGrams: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? Number(value) : null))
    .refine((value) => value === null || (Number.isInteger(value) && value >= 0 && value <= 1_000_000), "Enter grams as a whole number"),
};

/** MRP must be above the selling price when given (it is shown struck through). */
function mrpAbovePrice<T extends { price: string; compareAtPrice: string | null }>(value: T, context: z.RefinementCtx) {
  if (value.compareAtPrice !== null && Number(value.compareAtPrice) <= Number(value.price)) {
    context.addIssue({ code: "custom", path: ["compareAtPrice"], message: "MRP must be higher than the selling price (or leave it empty)" });
  }
}

const detailFields = {
  name: requiredText(255, "Enter the product name"),
  slug: optionalSlug,
  shortDescription: optionalText(1000),
  description: optionalText(20000),
  categoryIds: idList.refine((ids) => ids.length > 0, "Choose at least one category"),
  primaryCategoryId: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null),
  hsnCode,
  status: z.enum(["DRAFT", "ACTIVE"]).catch("DRAFT"),
  isFeatured: checkbox,
  metaTitle: optionalText(255),
  metaDescription: optionalText(500),
};

export const productDetailsSchema = z.object(detailFields);
export type ProductDetailsInput = z.infer<typeof productDetailsSchema>;

export const productCreateSchema = z
  .object({
    ...detailFields,
    sku: skuSchema,
    ...priceFields,
    initialStock: z
      .string()
      .trim()
      .optional()
      .transform((value) => (value ? Number(value) : 0))
      .refine((value) => Number.isInteger(value) && value >= 0 && value <= 1_000_000, "Enter a whole number of pieces"),
  })
  .superRefine(mrpAbovePrice);
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

/** Variant options arrive as fields named "option:<attributeId>" holding a value id. */
export function extractOptions(input: Record<string, unknown>): Record<string, string> {
  const options: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (key.startsWith("option:") && typeof value === "string" && value) options[key.slice(7)] = value;
  }
  return options;
}

export const variantInputSchema = z
  .object({
    sku: skuSchema,
    ...priceFields,
    isActive: checkbox,
    options: z.record(z.uuid(), z.uuid("Invalid option")).default({}),
  })
  .superRefine(mrpAbovePrice);
export type VariantInput = z.infer<typeof variantInputSchema>;

export const sizeSetSchema = z
  .object({
    attributeId: z.uuid("Choose an option type"),
    valueIds: idList.refine((ids) => ids.length > 0, "Tick at least one value"),
    skuPrefix: skuSchema,
    price: priceFields.price,
    compareAtPrice: priceFields.compareAtPrice,
  })
  .superRefine(mrpAbovePrice);
export type SizeSetInput = z.infer<typeof sizeSetSchema>;

export const stockAdjustmentSchema = z.object({
  variantId: z.uuid(),
  warehouseId: z.uuid("Choose a warehouse"),
  mode: z.enum(["set", "add", "remove"]),
  quantity: intInRange(0, 1_000_000),
  note: optionalText(500),
});
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;

export const productListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  status: z.enum(["all", "DRAFT", "ACTIVE", "ARCHIVED"]).catch("all"),
  stock: z.enum(["all", "in", "low", "out"]).catch("all"),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

export const stockListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  warehouse: z.uuid().optional().catch(undefined),
  status: z.enum(["all", "low", "out"]).catch("all"),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
export type StockListQuery = z.infer<typeof stockListQuerySchema>;
