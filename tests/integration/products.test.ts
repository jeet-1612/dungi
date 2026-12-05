import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { attributeInputSchema, attributeValueInputSchema } from "@/modules/catalog/attribute.schemas";
import { addAttributeValue, createAttribute, deleteAttribute, deleteAttributeValue } from "@/modules/catalog/attribute.service";
import { moveImage, removeImage, setPrimaryImage } from "@/modules/catalog/product-image.service";
import {
  extractOptions,
  productCreateSchema,
  productDetailsSchema,
  sizeSetSchema,
  variantInputSchema,
} from "@/modules/catalog/product.schemas";
import {
  addVariant,
  archiveProduct,
  createProduct,
  createSizeSet,
  deleteVariant,
  getProductForEdit,
  listProducts,
  restoreProduct,
  updateProductDetails,
  updateVariant,
} from "@/modules/catalog/product.service";
import { adjustStock, listStock } from "@/modules/inventory/inventory.service";
import { warehouseInputSchema } from "@/modules/inventory/warehouse.schemas";
import { createWarehouse, updateWarehouse } from "@/modules/inventory/warehouse.service";
import type { Actor } from "@/lib/actor";
import { cleanupTestData, createUser, testActor, uniqueName } from "../support/factories";

let actor: Actor;
let categoryId: string;
let warehouseId: string;
let size: { id: string; values: Record<string, string> };

async function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => "ok",
    (error: unknown) => (error instanceof AppError ? `${error.code}: ${error.message}` : `unexpected: ${String(error)}`),
  );
}

const sku = () => uniqueName("sku").toUpperCase();

function newProduct(overrides: Record<string, string | string[]> = {}) {
  const name = uniqueName("Saree");
  return productCreateSchema.parse({ name, slug: name.toLowerCase(), categoryIds: [categoryId], sku: sku(), price: "1299", compareAtPrice: "2499", ...overrides });
}

beforeAll(async () => {
  actor = testActor(await createUser({ type: "STAFF" }));
  categoryId = (await db.category.create({ data: { name: "it cat", slug: uniqueName("cat") } })).id;

  // Warehouses: reuse the test DB's default if one exists, otherwise create one.
  const state = await db.state.findFirstOrThrow({ where: { code: "OD" } });
  const existingDefault = await db.warehouse.findFirst({ where: { isDefault: true, deletedAt: null } });
  warehouseId =
    existingDefault?.id ??
    (await createWarehouse(actor, warehouseInputSchema.parse({ code: `IT-${Date.now()}`, name: "it main", line1: "1 Test Road", city: "Bhubaneswar", stateId: String(state.id), postalCode: "751001", isActive: "on" }))).id;

  const attribute = await createAttribute(actor, attributeInputSchema.parse({ name: uniqueName("Size"), isVariantAxis: "on" }));
  const values: Record<string, string> = {};
  for (const label of ["S", "M", "L"]) values[label] = (await addAttributeValue(actor, attribute.id, attributeValueInputSchema.parse({ value: label }))).id;
  size = { id: attribute.id, values };
});
afterAll(cleanupTestData);

describe("product form schemas", () => {
  it("requires MRP above the selling price and a category", () => {
    const bad = productCreateSchema.safeParse({ name: "X", categoryIds: "", sku: "A1", price: "500", compareAtPrice: "400" });
    expect(bad.success).toBe(false);
    expect(bad.error!.issues.map((issue) => issue.path[0])).toEqual(expect.arrayContaining(["categoryIds", "compareAtPrice"]));
  });

  it("normalizes SKU, money and single/multiple category fields", () => {
    const parsed = productCreateSchema.parse({ name: "X", categoryIds: categoryId, sku: " sc-sr101 ", price: "1299.5", compareAtPrice: "" });
    expect(parsed).toMatchObject({ sku: "SC-SR101", price: "1299.5", compareAtPrice: null, categoryIds: [categoryId], initialStock: 0, status: "DRAFT" });
    expect(productCreateSchema.safeParse({ name: "X", categoryIds: categoryId, sku: "A", price: "12.345" }).success).toBe(false);
    expect(productCreateSchema.safeParse({ name: "X", categoryIds: categoryId, sku: "A", price: "0" }).success).toBe(false);
    expect(productDetailsSchema.safeParse({ name: "X", categoryIds: categoryId, hsnCode: "123" }).success).toBe(false);
  });

  it("reads variant options from option:<attributeId> fields", () => {
    expect(extractOptions({ "option:a": "1", "option:b": "", sku: "x" })).toEqual({ a: "1" });
  });
});

describe("products", () => {
  it("creates a draft with its first variant, opening stock and correct listing columns", async () => {
    const input = newProduct({ initialStock: "7" });
    const { id } = await createProduct(actor, input);
    const product = await getProductForEdit(id);
    expect(product).toMatchObject({ status: "DRAFT", inStock: true, minPrice: 1299, maxPrice: 1299 });
    expect(product!.variants).toHaveLength(1);
    expect(product!.variants[0]).toMatchObject({ sku: input.sku, price: "1299.00", compareAtPrice: "2499.00", isDefault: true });
    expect(product!.variants[0]!.inventories[0]).toMatchObject({ onHand: 7, warehouseId });
    expect(await db.stockMovement.count({ where: { inventory: { variantId: product!.variants[0]!.id }, type: "RECEIVE", quantity: 7 } })).toBe(1);
    expect(await db.auditLog.count({ where: { entityId: id, action: "product.created" } })).toBe(1);
  });

  it("rejects a duplicate SKU or URL with a field error", async () => {
    const first = newProduct();
    await createProduct(actor, first);
    expect(await codeOf(createProduct(actor, newProduct({ sku: first.sku })))).toMatch(/^CONFLICT/);
    expect(await codeOf(createProduct(actor, newProduct({ slug: first.slug! })))).toMatch(/^CONFLICT/);
  });

  it("publishes, sets publishedAt, archives and restores as draft", async () => {
    const input = newProduct();
    const { id } = await createProduct(actor, input);
    await updateProductDetails(actor, id, productDetailsSchema.parse({ name: input.name, categoryIds: [categoryId], status: "ACTIVE", isFeatured: "on" }));
    let product = await db.product.findUniqueOrThrow({ where: { id } });
    expect(product.status).toBe("ACTIVE");
    expect(product.publishedAt).not.toBeNull();

    await archiveProduct(actor, id);
    product = await db.product.findUniqueOrThrow({ where: { id } });
    expect(product).toMatchObject({ status: "ARCHIVED", isFeatured: false });
    // Editing details keeps an archived product archived.
    await updateProductDetails(actor, id, productDetailsSchema.parse({ name: input.name, categoryIds: [categoryId], status: "ACTIVE" }));
    expect((await db.product.findUniqueOrThrow({ where: { id } })).status).toBe("ARCHIVED");

    await restoreProduct(actor, id);
    expect((await db.product.findUniqueOrThrow({ where: { id } })).status).toBe("DRAFT");
  });

  it("does not publish without an active variant", async () => {
    const input = newProduct();
    const { id } = await createProduct(actor, input);
    await db.productVariant.updateMany({ where: { productId: id }, data: { isActive: false } });
    expect(await codeOf(updateProductDetails(actor, id, productDetailsSchema.parse({ name: input.name, categoryIds: [categoryId], status: "ACTIVE" })))).toMatch(/^VALIDATION/);
  });

  it("searches by name and SKU and filters by status and stock", async () => {
    const stocked = newProduct({ initialStock: "3" });
    const { id } = await createProduct(actor, stocked);
    expect((await listProducts({ q: stocked.sku, status: "all", stock: "all", page: 1 })).items.map((item) => item.id)).toEqual([id]);
    const byName = await listProducts({ q: stocked.name, status: "DRAFT", stock: "in", page: 1 });
    expect(byName.items[0]).toMatchObject({ id, stock: 3, inStock: true });
    expect((await listProducts({ q: stocked.name, status: "all", stock: "low", page: 1 })).total).toBe(1); // 3 <= threshold 5
    expect((await listProducts({ q: stocked.name, status: "ACTIVE", stock: "all", page: 1 })).total).toBe(0);
  });
});

describe("variants and sizes", () => {
  it("replaces the starting variant with a size set and skips sizes that already exist", async () => {
    const input = newProduct();
    const { id } = await createProduct(actor, input);
    const prefix = uniqueName("KR").toUpperCase();
    const result = await createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.S, size.values.M], skuPrefix: prefix, price: "599", compareAtPrice: "1099" }));
    expect(result).toEqual({ created: 2, skipped: 0 });
    let product = await getProductForEdit(id);
    expect(product!.variants.map((variant) => variant.sku)).toEqual([`${prefix}-S`, `${prefix}-M`]);
    expect(product!.variants.map((variant) => variant.name)).toEqual(["S", "M"]);
    expect(product!.variants.filter((variant) => variant.isDefault)).toHaveLength(1);

    const again = await createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.M, size.values.L], skuPrefix: prefix, price: "649" }));
    expect(again).toEqual({ created: 1, skipped: 1 });
    product = await getProductForEdit(id);
    expect(product).toMatchObject({ minPrice: 599, maxPrice: 649 });
  });

  it("will not replace a starting variant that has stock", async () => {
    const { id } = await createProduct(actor, newProduct({ initialStock: "2" }));
    expect(await codeOf(createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.S], skuPrefix: "ITX", price: "100" })))).toMatch(/^CONFLICT: .* still has 2 in stock/);
  });

  it("retires (keeps) a starting variant that only has stock history, once its stock is 0", async () => {
    const { id } = await createProduct(actor, newProduct({ initialStock: "2" }));
    const starter = (await getProductForEdit(id))!.variants[0]!;
    await adjustStock(actor, { variantId: starter.id, warehouseId, mode: "set", quantity: 0, note: null });
    const prefix = uniqueName("RT").toUpperCase();
    expect(await createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.S, size.values.M], skuPrefix: prefix, price: "100" }))).toEqual({ created: 2, skipped: 0 });
    const retired = await db.productVariant.findUniqueOrThrow({ where: { id: starter.id } });
    expect(retired).toMatchObject({ isActive: false, isDefault: false });
    expect(retired.deletedAt).not.toBeNull();
    const live = (await getProductForEdit(id))!.variants;
    expect(live.map((variant) => variant.sku)).toEqual([`${prefix}-S`, `${prefix}-M`]);
    expect(live.filter((variant) => variant.isDefault)).toHaveLength(1);
  });

  it("adds and edits variants with consistent, unique options", async () => {
    const { id } = await createProduct(actor, newProduct());
    const product = await getProductForEdit(id);
    const starter = product!.variants[0]!;

    // Adding an option variant while the starter has no options asks to set the starter's options first.
    const sizeM = { [size.id]: size.values.M! };
    expect(await codeOf(addVariant(actor, id, variantInputSchema.parse({ sku: sku(), price: "500", isActive: "on", options: sizeM })))).toMatch(/^CONFLICT: Variant .* has no options/);

    await updateVariant(actor, starter.id, variantInputSchema.parse({ sku: starter.sku, price: "500", isActive: "on", options: { [size.id]: size.values.S! } }));
    await addVariant(actor, id, variantInputSchema.parse({ sku: sku(), price: "550", compareAtPrice: "900", isActive: "on", options: sizeM }));
    expect(await codeOf(addVariant(actor, id, variantInputSchema.parse({ sku: sku(), price: "550", isActive: "on", options: sizeM })))).toMatch(/^CONFLICT: Variant .* already has these options/);
    expect(await codeOf(addVariant(actor, id, variantInputSchema.parse({ sku: sku(), price: "550", isActive: "on", options: {} })))).toMatch(/^VALIDATION/);

    const updated = await getProductForEdit(id);
    expect(updated!.variants.map((variant) => variant.optionLabel)).toEqual(["S", "M"]);
    expect(updated).toMatchObject({ minPrice: 500, maxPrice: 550 });
  });

  it("deletes safely: never the last variant, never with stock; retires variants with stock history", async () => {
    const { id } = await createProduct(actor, newProduct());
    const prefix = uniqueName("DL").toUpperCase();
    await createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.S, size.values.M, size.values.L], skuPrefix: prefix, price: "300" }));
    const [small, medium, large] = (await getProductForEdit(id))!.variants;

    await deleteVariant(actor, small!.id); // never stocked: removed completely
    expect(await db.productVariant.count({ where: { id: small!.id } })).toBe(0);

    await adjustStock(actor, { variantId: medium!.id, warehouseId, mode: "set", quantity: 4, note: null });
    expect(await codeOf(deleteVariant(actor, medium!.id))).toMatch(/^CONFLICT: .* still has 4 in stock/);
    await adjustStock(actor, { variantId: medium!.id, warehouseId, mode: "set", quantity: 0, note: "count correction" });
    await deleteVariant(actor, medium!.id); // has history: retired, kept for the ledger
    expect(await db.productVariant.findUniqueOrThrow({ where: { id: medium!.id } })).toMatchObject({ isActive: false });
    expect((await db.productVariant.findUniqueOrThrow({ where: { id: medium!.id } })).deletedAt).not.toBeNull();

    expect(await codeOf(deleteVariant(actor, large!.id))).toMatch(/^CONFLICT: A product needs at least one variant/);
    expect((await getProductForEdit(id))!.variants.filter((variant) => variant.isDefault).map((variant) => variant.id)).toEqual([large!.id]);
  });
});

describe("stock", () => {
  it("sets, adds and removes stock with a ledger entry each time and keeps in_stock correct", async () => {
    const { id } = await createProduct(actor, newProduct());
    const variantId = (await getProductForEdit(id))!.variants[0]!.id;
    expect((await db.product.findUniqueOrThrow({ where: { id } })).inStock).toBe(false);

    await adjustStock(actor, { variantId, warehouseId, mode: "set", quantity: 10, note: null });
    await adjustStock(actor, { variantId, warehouseId, mode: "add", quantity: 5, note: "new delivery" });
    await adjustStock(actor, { variantId, warehouseId, mode: "remove", quantity: 15, note: "damaged" });
    const movements = await db.stockMovement.findMany({ where: { inventory: { variantId } }, orderBy: { createdAt: "asc" } });
    expect(movements.map((movement) => [movement.type, movement.quantity, movement.onHandAfter])).toEqual([
      ["ADJUSTMENT", 10, 10],
      ["RECEIVE", 5, 15],
      ["ADJUSTMENT", -15, 0],
    ]);
    expect(movements.every((movement) => movement.createdById === actor.id)).toBe(true);
    expect((await db.product.findUniqueOrThrow({ where: { id } })).inStock).toBe(false);

    expect(await codeOf(adjustStock(actor, { variantId, warehouseId, mode: "remove", quantity: 1, note: null }))).toMatch(/^VALIDATION/);
  });

  it("never lets stock drop below what is reserved for orders", async () => {
    const { id } = await createProduct(actor, newProduct({ initialStock: "5" }));
    const variantId = (await getProductForEdit(id))!.variants[0]!.id;
    await db.inventory.updateMany({ where: { variantId, warehouseId }, data: { reserved: 3 } });
    expect(await codeOf(adjustStock(actor, { variantId, warehouseId, mode: "set", quantity: 2, note: null }))).toMatch(/^VALIDATION: 3 pieces are reserved/);
    await adjustStock(actor, { variantId, warehouseId, mode: "set", quantity: 3, note: null });
    expect((await db.product.findUniqueOrThrow({ where: { id } })).inStock).toBe(false); // 3 on hand, 3 reserved
  });

  it("handles concurrent adjustments without losing updates", async () => {
    const { id } = await createProduct(actor, newProduct());
    const variantId = (await getProductForEdit(id))!.variants[0]!.id;
    await Promise.all(Array.from({ length: 8 }, () => adjustStock(actor, { variantId, warehouseId, mode: "add", quantity: 1, note: null })));
    expect((await db.inventory.findFirstOrThrow({ where: { variantId, warehouseId } })).onHand).toBe(8);
    expect(await db.stockMovement.count({ where: { inventory: { variantId } } })).toBe(8);
  });

  it("lists stock for a warehouse with search and low/out filters", async () => {
    const input = newProduct({ initialStock: "2" });
    await createProduct(actor, input);
    const all = await listStock({ q: input.sku, status: "all", page: 1, warehouse: warehouseId });
    expect(all.items[0]).toMatchObject({ sku: input.sku, onHand: 2, available: 2 });
    expect((await listStock({ q: input.sku, status: "low", page: 1 })).total).toBe(1);
    expect((await listStock({ q: input.sku, status: "out", page: 1 })).total).toBe(0);
  });
});

describe("attributes and warehouses", () => {
  it("never deletes attribute values or attributes that are in use", async () => {
    const { id } = await createProduct(actor, newProduct());
    await createSizeSet(actor, id, sizeSetSchema.parse({ attributeId: size.id, valueIds: [size.values.L], skuPrefix: uniqueName("AT").toUpperCase(), price: "100" }));
    expect(await codeOf(deleteAttributeValue(actor, size.values.L!))).toMatch(/^CONFLICT/);
    expect(await codeOf(deleteAttribute(actor, size.id))).toMatch(/^CONFLICT/);

    const spare = await createAttribute(actor, attributeInputSchema.parse({ name: uniqueName("Fabric") }));
    const cotton = await addAttributeValue(actor, spare.id, attributeValueInputSchema.parse({ value: "Cotton" }));
    expect(await codeOf(addAttributeValue(actor, spare.id, attributeValueInputSchema.parse({ value: "Cotton" })))).toMatch(/^CONFLICT/);
    await deleteAttributeValue(actor, cotton.id);
    await deleteAttribute(actor, spare.id);
    expect(await db.productAttribute.count({ where: { id: spare.id } })).toBe(0);
  });

  it("keeps exactly one default warehouse and checks the GSTIN state code", async () => {
    const state = await db.state.findFirstOrThrow({ where: { code: "OD" } });
    const base = { name: "it second", line1: "2 Test Road", city: "Cuttack", stateId: String(state.id), postalCode: "753001", isActive: "on" };
    expect(await codeOf(createWarehouse(actor, warehouseInputSchema.parse({ ...base, code: `IT-G${Date.now()}`, gstin: "27ABCDE1234F1Z5" })))).toMatch(/^VALIDATION: A GSTIN for this state starts with 21/);

    const second = await createWarehouse(actor, warehouseInputSchema.parse({ ...base, code: `IT-S${Date.now()}`, isDefault: "on", gstin: "21ABCDE1234F1Z5" }));
    expect(await db.warehouse.count({ where: { isDefault: true, deletedAt: null } })).toBe(1);
    expect((await db.warehouse.findUniqueOrThrow({ where: { id: second.id } })).isDefault).toBe(true);
    // The default cannot be unticked directly; restore the original default for other tests.
    expect(await codeOf(updateWarehouse(actor, second.id, warehouseInputSchema.parse({ ...base, code: `IT-S${Date.now()}`, isActive: "on" })))).toMatch(/^VALIDATION/);
    const original = await db.warehouse.findUniqueOrThrow({ where: { id: warehouseId }, include: { state: true } });
    await updateWarehouse(actor, warehouseId, warehouseInputSchema.parse({
      code: original.code, name: original.name, line1: original.line1, city: original.city, stateId: String(original.stateId), postalCode: original.postalCode, isActive: "on", isDefault: "on",
    }));
    expect((await db.warehouse.findUniqueOrThrow({ where: { id: second.id } })).isDefault).toBe(false);
  });
});

describe("product photos", () => {
  it("sets the cover photo, reorders and removes (promoting the next photo)", async () => {
    const { id } = await createProduct(actor, newProduct());
    const images = [];
    for (let position = 0; position < 3; position++) {
      images.push(await db.productImage.create({ data: { productId: id, url: `https://res.cloudinary.com/demo/${position}.jpg`, publicId: `it/${position}`, position, isPrimary: position === 0 } }));
    }
    await setPrimaryImage(actor, images[2]!.id);
    expect((await db.productImage.findMany({ where: { productId: id, isPrimary: true } })).map((image) => image.id)).toEqual([images[2]!.id]);

    await moveImage(actor, images[2]!.id, "up");
    const order = (await db.productImage.findMany({ where: { productId: id }, orderBy: { position: "asc" } })).map((image) => image.id);
    expect(order).toEqual([images[0]!.id, images[2]!.id, images[1]!.id]);

    await removeImage(actor, images[2]!.id);
    const remaining = await db.productImage.findMany({ where: { productId: id }, orderBy: { position: "asc" } });
    expect(remaining).toHaveLength(2);
    expect(remaining.filter((image) => image.isPrimary)).toHaveLength(1);
  });
});
