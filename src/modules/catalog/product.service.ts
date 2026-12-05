import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { auditAdmin, type Actor } from "@/lib/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { toSlug } from "@/lib/validation";
import { refreshProductAggregates } from "@/modules/catalog/product-aggregates";
import type { ProductCreateInput, ProductDetailsInput, ProductListQuery, SizeSetInput, VariantInput } from "@/modules/catalog/product.schemas";
import { recordStockChange } from "@/modules/inventory/inventory.service";

export const PRODUCT_PAGE_SIZE = 20;
const liveVariant = { deletedAt: null } as const;

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function listProducts(query: ProductListQuery) {
  const where: Prisma.ProductWhereInput = { deletedAt: null };
  if (query.status !== "all") where.status = query.status;
  if (query.category) where.categories = { some: { categoryId: query.category } };
  if (query.q) {
    where.OR = [{ name: { contains: query.q } }, { slug: { contains: query.q } }, { variants: { some: { sku: { contains: query.q }, ...liveVariant } } }];
  }
  if (query.stock === "in") where.inStock = true;
  if (query.stock === "out") where.inStock = false;
  if (query.stock === "low") {
    const rows = await db.$queryRaw<{ product_id: string }[]>`
      SELECT DISTINCT v.product_id
      FROM inventories i
      JOIN product_variants v ON v.id = i.variant_id
      WHERE v.is_active = 1 AND v.deleted_at IS NULL
        AND i.on_hand > i.reserved AND (i.on_hand - i.reserved) <= i.low_stock_threshold`;
    where.id = { in: rows.map((row) => row.product_id) };
  }

  const [total, products] = await Promise.all([
    db.product.count({ where }),
    db.product.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (query.page - 1) * PRODUCT_PAGE_SIZE,
      take: PRODUCT_PAGE_SIZE,
      select: {
        id: true, name: true, slug: true, status: true, isFeatured: true, inStock: true, minPrice: true, maxPrice: true, updatedAt: true,
        images: { orderBy: [{ isPrimary: "desc" }, { position: "asc" }], take: 1, select: { url: true } },
        categories: { orderBy: { isPrimary: "desc" }, select: { category: { select: { name: true } } } },
        variants: { where: liveVariant, orderBy: [{ isDefault: "desc" }, { position: "asc" }], select: { sku: true } },
      },
    }),
  ]);

  const ids = products.map((product) => product.id);
  const stock = ids.length
    ? await db.$queryRaw<{ product_id: string; available: number | bigint | null }[]>`
        SELECT v.product_id, SUM(i.on_hand - i.reserved) AS available
        FROM inventories i JOIN product_variants v ON v.id = i.variant_id
        WHERE v.product_id IN (${Prisma.join(ids)}) AND v.is_active = 1 AND v.deleted_at IS NULL
        GROUP BY v.product_id`
    : [];
  const stockById = new Map(stock.map((row) => [row.product_id, Number(row.available ?? 0)]));

  return {
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / PRODUCT_PAGE_SIZE)),
    items: products.map((product) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      status: product.status,
      isFeatured: product.isFeatured,
      inStock: product.inStock,
      minPrice: Number(product.minPrice),
      maxPrice: Number(product.maxPrice),
      updatedAt: product.updatedAt,
      imageUrl: product.images[0]?.url ?? null,
      categories: product.categories.map((link) => link.category.name),
      skus: product.variants.map((variant) => variant.sku),
      stock: stockById.get(product.id) ?? 0,
    })),
  };
}

/** Everything the product editor needs. Decimals become numbers/strings for the client. */
export async function getProductForEdit(id: string) {
  const product = await db.product.findFirst({
    where: { id, deletedAt: null },
    include: {
      categories: { select: { categoryId: true, isPrimary: true } },
      images: { orderBy: [{ position: "asc" }] },
      variants: {
        where: liveVariant,
        orderBy: [{ position: "asc" }],
        include: {
          options: { include: { attribute: { select: { name: true, sortOrder: true } }, attributeValue: { select: { value: true } } } },
          inventories: { select: { id: true, warehouseId: true, onHand: true, reserved: true, lowStockThreshold: true } },
          _count: { select: { orderItems: true } },
        },
      },
    },
  });
  if (!product) return null;
  return {
    ...product,
    minPrice: Number(product.minPrice),
    maxPrice: Number(product.maxPrice),
    avgRating: Number(product.avgRating),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      sku: variant.sku,
      name: variant.name,
      price: variant.price.toFixed(2),
      compareAtPrice: variant.compareAtPrice?.toFixed(2) ?? null,
      costPrice: variant.costPrice?.toFixed(2) ?? null,
      weightGrams: variant.weightGrams,
      isDefault: variant.isDefault,
      isActive: variant.isActive,
      orderCount: variant._count.orderItems,
      options: Object.fromEntries(variant.options.map((option) => [option.attributeId, option.attributeValueId])),
      optionLabel: variant.options
        .sort((a, b) => a.attribute.sortOrder - b.attribute.sortOrder)
        .map((option) => option.attributeValue.value)
        .join(" / "),
      inventories: variant.inventories,
    })),
  };
}
export type ProductForEdit = NonNullable<Awaited<ReturnType<typeof getProductForEdit>>>;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

async function uniqueProductSlug(tx: Prisma.TransactionClient, base: string, excludeId?: string) {
  const root = base || "product";
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const clash = await tx.product.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!clash || clash.id === excludeId) return candidate;
  }
  throw new AppError("CONFLICT", "Could not generate a unique URL. Enter one manually.", { slug: ["Enter a URL"] });
}

async function resolveSlug(tx: Prisma.TransactionClient, input: { slug: string | null; name: string }, excludeId?: string) {
  if (!input.slug) return uniqueProductSlug(tx, toSlug(input.name), excludeId);
  const clash = await tx.product.findUnique({ where: { slug: input.slug }, select: { id: true } });
  if (clash && clash.id !== excludeId) throw new AppError("CONFLICT", "Another product already uses this URL.", { slug: ["Already in use: choose another"] });
  return input.slug;
}

async function assertCategories(tx: Prisma.TransactionClient, input: { categoryIds: string[]; primaryCategoryId: string | null }) {
  const found = await tx.category.count({ where: { id: { in: input.categoryIds }, deletedAt: null } });
  if (found !== input.categoryIds.length) throw new AppError("VALIDATION", "One of the selected categories no longer exists.", { categoryIds: ["Choose again"] });
  const primary = input.primaryCategoryId && input.categoryIds.includes(input.primaryCategoryId) ? input.primaryCategoryId : input.categoryIds[0]!;
  return input.categoryIds.map((categoryId, index) => ({ categoryId, isPrimary: categoryId === primary, sortOrder: index }));
}

async function assertSkuFree(tx: Prisma.TransactionClient, sku: string, excludeVariantId?: string) {
  const clash = await tx.productVariant.findUnique({ where: { sku }, select: { id: true } });
  if (clash && clash.id !== excludeVariantId) throw new AppError("CONFLICT", `SKU ${sku} is already used by another product.`, { sku: ["Already in use"] });
}

/** A product can only go live with a category and at least one active, priced variant. */
async function assertPublishable(tx: Prisma.TransactionClient, productId: string) {
  const [categories, variants] = await Promise.all([
    tx.productCategory.count({ where: { productId } }),
    tx.productVariant.count({ where: { productId, isActive: true, ...liveVariant, price: { gt: 0 } } }),
  ]);
  if (!categories) throw new AppError("VALIDATION", "Add the product to a category before publishing it.");
  if (!variants) throw new AppError("VALIDATION", "Add at least one active variant with a price before publishing.");
}

function knownConflicts(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    const target = String(error.meta?.target ?? "");
    if (target.includes("sku")) throw new AppError("CONFLICT", "This SKU is already used by another product.", { sku: ["Already in use"] });
    throw new AppError("CONFLICT", "Another product already uses this URL.", { slug: ["Already in use: choose another"] });
  }
  throw error;
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function createProduct(actor: Actor, input: ProductCreateInput) {
  try {
    return await db.$transaction(async (tx) => {
      const categories = await assertCategories(tx, input);
      const slug = await resolveSlug(tx, input);
      await assertSkuFree(tx, input.sku);

      const product = await tx.product.create({
        data: {
          name: input.name, slug, shortDescription: input.shortDescription, description: input.description, hsnCode: input.hsnCode,
          status: "DRAFT", isFeatured: input.isFeatured, metaTitle: input.metaTitle, metaDescription: input.metaDescription,
          categories: { create: categories },
          variants: {
            create: {
              sku: input.sku, price: input.price, compareAtPrice: input.compareAtPrice, costPrice: input.costPrice,
              weightGrams: input.weightGrams, isDefault: true, position: 0,
            },
          },
        },
        select: { id: true, variants: { select: { id: true } } },
      });

      if (input.initialStock > 0) {
        const warehouse = await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true, deletedAt: null }, select: { id: true } });
        if (!warehouse) throw new AppError("VALIDATION", "Add a warehouse before entering stock (Inventory › Warehouses).", { initialStock: ["Add a warehouse first"] });
        await recordStockChange(tx, actor, { variantId: product.variants[0]!.id, warehouseId: warehouse.id, mode: "add", quantity: input.initialStock, note: "Opening stock" });
      }

      if (input.status === "ACTIVE") {
        await assertPublishable(tx, product.id);
        await tx.product.update({ where: { id: product.id }, data: { status: "ACTIVE", publishedAt: new Date() } });
      }
      await refreshProductAggregates(tx, product.id);
      await auditAdmin(tx, actor, { action: "product.created", entityType: "product", entityId: product.id, after: { name: input.name, slug, sku: input.sku, price: input.price, status: input.status } });
      return { id: product.id };
    });
  } catch (error) {
    knownConflicts(error);
  }
}

export async function updateProductDetails(actor: Actor, id: string, input: ProductDetailsInput) {
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.product.findFirst({ where: { id, deletedAt: null } });
      if (!existing) throw new AppError("NOT_FOUND", "This product no longer exists.");
      const categories = await assertCategories(tx, input);
      const slug = await resolveSlug(tx, input, id);

      await tx.productCategory.deleteMany({ where: { productId: id } });
      await tx.productCategory.createMany({ data: categories.map((link) => ({ ...link, productId: id })) });

      // Archived products keep their status here; restoring is a separate, explicit action.
      const status = existing.status === "ARCHIVED" ? "ARCHIVED" : input.status;
      if (status === "ACTIVE") await assertPublishable(tx, id);

      await tx.product.update({
        where: { id },
        data: {
          name: input.name, slug, shortDescription: input.shortDescription, description: input.description, hsnCode: input.hsnCode,
          status, isFeatured: input.isFeatured, metaTitle: input.metaTitle, metaDescription: input.metaDescription,
          ...(status === "ACTIVE" && !existing.publishedAt ? { publishedAt: new Date() } : {}),
        },
      });
      await auditAdmin(tx, actor, {
        action: "product.updated", entityType: "product", entityId: id,
        before: { name: existing.name, slug: existing.slug, status: existing.status, isFeatured: existing.isFeatured },
        after: { name: input.name, slug, status, isFeatured: input.isFeatured, categoryIds: input.categoryIds },
      });
    });
  } catch (error) {
    knownConflicts(error);
  }
}

/** Hides the product from the store without deleting anything (orders keep their history). */
export async function archiveProduct(actor: Actor, id: string) {
  await db.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({ where: { id, deletedAt: null }, select: { status: true } });
    if (!existing) throw new AppError("NOT_FOUND", "This product no longer exists.");
    if (existing.status === "ARCHIVED") return;
    await tx.product.update({ where: { id }, data: { status: "ARCHIVED", isFeatured: false } });
    await auditAdmin(tx, actor, { action: "product.archived", entityType: "product", entityId: id, before: { status: existing.status }, after: { status: "ARCHIVED" } });
  });
}

/** Brings an archived product back as a draft, to be reviewed before publishing again. */
export async function restoreProduct(actor: Actor, id: string) {
  await db.$transaction(async (tx) => {
    const existing = await tx.product.findFirst({ where: { id, deletedAt: null }, select: { status: true } });
    if (!existing) throw new AppError("NOT_FOUND", "This product no longer exists.");
    if (existing.status !== "ARCHIVED") return;
    await tx.product.update({ where: { id }, data: { status: "DRAFT" } });
    await auditAdmin(tx, actor, { action: "product.restored", entityType: "product", entityId: id, before: { status: "ARCHIVED" }, after: { status: "DRAFT" } });
  });
}

// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

/**
 * Validates a variant's options: each must be a variant-axis attribute with a
 * value that belongs to it; every variant of a product uses the same option
 * types; no two variants share the same combination. Returns the display name.
 */
async function validateOptions(tx: Prisma.TransactionClient, productId: string, options: Record<string, string>, excludeVariantId?: string) {
  const attributeIds = Object.keys(options);
  const values = await tx.productAttributeValue.findMany({
    where: { id: { in: Object.values(options) } },
    select: { id: true, value: true, attributeId: true, attribute: { select: { isVariantAxis: true, sortOrder: true, name: true } } },
  });
  for (const [attributeId, valueId] of Object.entries(options)) {
    const value = values.find((candidate) => candidate.id === valueId);
    if (!value || value.attributeId !== attributeId || !value.attribute.isVariantAxis) {
      throw new AppError("VALIDATION", "One of the selected options is not valid.", { options: ["Choose the options again"] });
    }
  }

  const siblings = await tx.productVariant.findMany({
    where: { productId, ...liveVariant, ...(excludeVariantId ? { id: { not: excludeVariantId } } : {}) },
    select: { sku: true, options: { select: { attributeId: true, attributeValueId: true } } },
  });
  const signature = (pairs: { attributeId: string; attributeValueId: string }[]) =>
    pairs.map((pair) => `${pair.attributeId}=${pair.attributeValueId}`).sort().join("&");
  const mine = signature(Object.entries(options).map(([attributeId, attributeValueId]) => ({ attributeId, attributeValueId })));

  for (const sibling of siblings) {
    const siblingAxes = sibling.options.map((option) => option.attributeId).sort().join(",");
    if (siblingAxes !== [...attributeIds].sort().join(",")) {
      if (sibling.options.length === 0) {
        throw new AppError("CONFLICT", `Variant ${sibling.sku} has no options yet. Edit it and choose its options (e.g. size) first, so every variant uses the same option types.`, { options: ["Set options on the existing variant first"] });
      }
      throw new AppError("VALIDATION", "Every variant of a product must use the same option types (for example Size, or Size and Colour).", { options: ["Use the same option types as the other variants"] });
    }
    if (signature(sibling.options) === mine) {
      throw new AppError("CONFLICT", attributeIds.length ? `Variant ${sibling.sku} already has these options.` : "This product already has a variant without options.", { options: ["This combination already exists"] });
    }
  }

  return values
    .sort((a, b) => a.attribute.sortOrder - b.attribute.sortOrder || a.attribute.name.localeCompare(b.attribute.name))
    .map((value) => value.value)
    .join(" / ") || null;
}

export async function addVariant(actor: Actor, productId: string, input: VariantInput) {
  try {
    return await db.$transaction(async (tx) => {
      const product = await tx.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
      if (!product) throw new AppError("NOT_FOUND", "This product no longer exists.");
      const name = await validateOptions(tx, productId, input.options);
      await assertSkuFree(tx, input.sku);
      const last = await tx.productVariant.aggregate({ where: { productId }, _max: { position: true } });
      const variant = await tx.productVariant.create({
        data: {
          productId, sku: input.sku, name, price: input.price, compareAtPrice: input.compareAtPrice, costPrice: input.costPrice,
          weightGrams: input.weightGrams, isActive: input.isActive, position: (last._max.position ?? -1) + 1,
          options: { create: Object.entries(input.options).map(([attributeId, attributeValueId]) => ({ attributeId, attributeValueId })) },
        },
        select: { id: true },
      });
      await refreshProductAggregates(tx, productId);
      await auditAdmin(tx, actor, { action: "product.variant_added", entityType: "product", entityId: productId, after: { sku: input.sku, name, price: input.price } });
      return variant;
    });
  } catch (error) {
    knownConflicts(error);
  }
}

export async function updateVariant(actor: Actor, variantId: string, input: VariantInput) {
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.productVariant.findFirst({ where: { id: variantId, ...liveVariant }, include: { product: { select: { status: true } } } });
      if (!existing) throw new AppError("NOT_FOUND", "This variant no longer exists.");
      const name = await validateOptions(tx, existing.productId, input.options, variantId);
      await assertSkuFree(tx, input.sku, variantId);

      await tx.productVariantOption.deleteMany({ where: { variantId } });
      await tx.productVariant.update({
        where: { id: variantId },
        data: {
          sku: input.sku, name, price: input.price, compareAtPrice: input.compareAtPrice, costPrice: input.costPrice,
          weightGrams: input.weightGrams, isActive: input.isActive,
          options: { create: Object.entries(input.options).map(([attributeId, attributeValueId]) => ({ attributeId, attributeValueId })) },
        },
      });
      if (existing.product.status === "ACTIVE") {
        const stillSellable = await tx.productVariant.count({ where: { productId: existing.productId, isActive: true, ...liveVariant } });
        if (!stillSellable) throw new AppError("CONFLICT", "A published product needs at least one active variant. Archive the product instead.");
      }
      await refreshProductAggregates(tx, existing.productId);
      await auditAdmin(tx, actor, {
        action: "product.variant_updated", entityType: "product", entityId: existing.productId,
        before: { sku: existing.sku, price: existing.price.toFixed(2), compareAtPrice: existing.compareAtPrice?.toFixed(2) ?? null, isActive: existing.isActive },
        after: { sku: input.sku, name, price: input.price, compareAtPrice: input.compareAtPrice, isActive: input.isActive },
      });
    });
  } catch (error) {
    knownConflicts(error);
  }
}

/**
 * Removes a variant safely:
 * - never the last one, never one that has been ordered (deactivate instead),
 * - never while it still has stock (set stock to 0 first),
 * - variants with stock history are retired (kept for the ledger, SKU stays reserved).
 */
export async function deleteVariant(actor: Actor, variantId: string) {
  await db.$transaction(async (tx) => {
    const variant = await tx.productVariant.findFirst({
      where: { id: variantId, ...liveVariant },
      include: { inventories: { select: { id: true, onHand: true, reserved: true } }, _count: { select: { orderItems: true } } },
    });
    if (!variant) throw new AppError("NOT_FOUND", "This variant no longer exists.");
    const siblings = await tx.productVariant.count({ where: { productId: variant.productId, ...liveVariant, id: { not: variantId } } });
    if (!siblings) throw new AppError("CONFLICT", "A product needs at least one variant. Archive the product instead.");
    if (variant._count.orderItems > 0) throw new AppError("CONFLICT", `${variant.sku} has been ordered, so it cannot be deleted. Deactivate it instead.`);
    const onHand = variant.inventories.reduce((sum, row) => sum + row.onHand, 0);
    if (onHand > 0) throw new AppError("CONFLICT", `${variant.sku} still has ${onHand} in stock. Set its stock to 0 first.`);

    const hasHistory = (await tx.stockMovement.count({ where: { inventoryId: { in: variant.inventories.map((row) => row.id) } } })) > 0;
    if (hasHistory) {
      await tx.productVariant.update({ where: { id: variantId }, data: { deletedAt: new Date(), isActive: false, isDefault: false } });
    } else {
      await tx.inventory.deleteMany({ where: { variantId } });
      await tx.productVariant.delete({ where: { id: variantId } });
    }
    if (variant.isDefault) {
      const next = await tx.productVariant.findFirst({ where: { productId: variant.productId, ...liveVariant }, orderBy: { position: "asc" }, select: { id: true } });
      if (next) await tx.productVariant.update({ where: { id: next.id }, data: { isDefault: true } });
    }
    await refreshProductAggregates(tx, variant.productId);
    await auditAdmin(tx, actor, { action: hasHistory ? "product.variant_retired" : "product.variant_deleted", entityType: "product", entityId: variant.productId, before: { sku: variant.sku } });
  });
}

/**
 * Quick setup for the common case: one option type (usually Size) with the same
 * price for every value. Skips values that already exist. If the product only has
 * its starting variant (no options, never sold, no stock history), that variant
 * is replaced by the new ones.
 */
export async function createSizeSet(actor: Actor, productId: string, input: SizeSetInput) {
  try {
    return await db.$transaction(async (tx) => {
      const product = await tx.product.findFirst({ where: { id: productId, deletedAt: null }, select: { id: true } });
      if (!product) throw new AppError("NOT_FOUND", "This product no longer exists.");
      const attribute = await tx.productAttribute.findUnique({
        where: { id: input.attributeId },
        select: { name: true, isVariantAxis: true, values: { where: { id: { in: input.valueIds } }, orderBy: [{ sortOrder: "asc" }], select: { id: true, value: true, slug: true } } },
      });
      if (!attribute?.isVariantAxis || attribute.values.length !== input.valueIds.length) {
        throw new AppError("VALIDATION", "Choose values of one option type.", { valueIds: ["Choose again"] });
      }

      const variants = await tx.productVariant.findMany({
        where: { productId, ...liveVariant },
        include: { options: true, inventories: { select: { id: true, onHand: true } }, _count: { select: { orderItems: true } } },
      });
      const optionVariants = variants.filter((variant) => variant.options.length > 0);
      const plain = variants.filter((variant) => variant.options.length === 0);

      if (optionVariants.some((variant) => variant.options.length !== 1 || variant.options[0]!.attributeId !== input.attributeId)) {
        throw new AppError("VALIDATION", `This product's variants use other option types. Add variants one by one instead.`);
      }
      // The starting variant (no options) is replaced by the new sizes. It is
      // never replaced while it holds stock or has been ordered; if it only has
      // stock history it is retired (kept for the ledger) instead of deleted.
      for (const starter of plain) {
        const onHand = starter.inventories.reduce((sum, row) => sum + row.onHand, 0);
        const how = `Edit variant ${starter.sku} to choose its ${attribute.name} instead, then add the other sizes.`;
        if (starter._count.orderItems > 0) throw new AppError("CONFLICT", `${starter.sku} has been ordered, so it cannot be replaced. ${how}`);
        if (onHand > 0) throw new AppError("CONFLICT", `${starter.sku} still has ${onHand} in stock. Set its stock to 0 first, or: ${how}`);
        const history = await tx.stockMovement.count({ where: { inventoryId: { in: starter.inventories.map((row) => row.id) } } });
        if (history > 0) {
          await tx.productVariant.update({ where: { id: starter.id }, data: { isActive: false, isDefault: false, deletedAt: new Date() } });
        } else {
          await tx.inventory.deleteMany({ where: { variantId: starter.id } });
          await tx.productVariant.delete({ where: { id: starter.id } });
        }
      }

      const existingValues = new Set(optionVariants.map((variant) => variant.options[0]!.attributeValueId));
      const toCreate = attribute.values.filter((value) => !existingValues.has(value.id));
      let position = Math.max(-1, ...optionVariants.map((variant) => variant.position)) + 1;
      const skus: string[] = [];
      for (const value of toCreate) {
        const sku = `${input.skuPrefix}-${value.slug.toUpperCase()}`.slice(0, 64);
        await assertSkuFree(tx, sku);
        await tx.productVariant.create({
          data: {
            productId, sku, name: value.value, price: input.price, compareAtPrice: input.compareAtPrice, position: position++,
            isDefault: optionVariants.length === 0 && skus.length === 0,
            options: { create: { attributeId: input.attributeId, attributeValueId: value.id } },
          },
        });
        skus.push(sku);
      }
      await refreshProductAggregates(tx, productId);
      await auditAdmin(tx, actor, { action: "product.size_set_created", entityType: "product", entityId: productId, after: { attribute: attribute.name, skus, price: input.price } });
      return { created: skus.length, skipped: input.valueIds.length - skus.length };
    });
  } catch (error) {
    knownConflicts(error);
  }
}
