import "server-only";

import { Prisma } from "@/generated/prisma/client";
import type { Actor } from "@/lib/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { refreshProductAggregates } from "@/modules/catalog/product-aggregates";
import type { StockAdjustmentInput, StockListQuery } from "@/modules/catalog/product.schemas";

export const STOCK_PAGE_SIZE = 25;

/**
 * Applies a manual stock change inside an existing transaction: locks the
 * inventory row, never lets on-hand drop below reserved (pieces held for
 * orders) or zero, and appends to the stock ledger (stock_movements).
 */
export async function recordStockChange(tx: Prisma.TransactionClient, actor: Actor, input: Omit<StockAdjustmentInput, "note"> & { note: string | null }) {
  const variant = await tx.productVariant.findFirst({ where: { id: input.variantId, deletedAt: null }, select: { productId: true, sku: true } });
  if (!variant) throw new AppError("NOT_FOUND", "This variant no longer exists.");
  const warehouse = await tx.warehouse.findFirst({ where: { id: input.warehouseId, deletedAt: null, isActive: true }, select: { id: true } });
  if (!warehouse) throw new AppError("VALIDATION", "Choose an active warehouse.", { warehouseId: ["Choose an active warehouse"] });

  // Create the row if needed, then lock it so concurrent adjustments serialize.
  await tx.$executeRaw`
    INSERT INTO inventories (id, variant_id, warehouse_id, on_hand, reserved, low_stock_threshold, created_at, updated_at)
    VALUES (UUID(), ${input.variantId}, ${input.warehouseId}, 0, 0, 5, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))
    ON DUPLICATE KEY UPDATE id = id`;
  const [row] = await tx.$queryRaw<{ id: string; on_hand: number; reserved: number }[]>`
    SELECT id, on_hand, reserved FROM inventories WHERE variant_id = ${input.variantId} AND warehouse_id = ${input.warehouseId} FOR UPDATE`;
  if (!row) throw new AppError("NOT_FOUND", "Stock record not found.");

  const onHand = Number(row.on_hand);
  const reserved = Number(row.reserved);
  const next = input.mode === "set" ? input.quantity : input.mode === "add" ? onHand + input.quantity : onHand - input.quantity;
  if (next < 0) throw new AppError("VALIDATION", `Only ${onHand} in stock: cannot remove ${input.quantity}.`, { quantity: ["More than in stock"] });
  if (next < reserved) {
    throw new AppError("VALIDATION", `${reserved} piece${reserved === 1 ? " is" : "s are"} reserved for open orders, so stock cannot go below ${reserved}.`, { quantity: [`At least ${reserved}`] });
  }
  const delta = next - onHand;
  if (delta === 0) return { onHand, changed: false };

  // Raw UPDATE: Prisma's update() re-reads the row through this transaction's
  // snapshot, which may predate a concurrent insert of the same row.
  await tx.$executeRaw`UPDATE inventories SET on_hand = ${next}, updated_at = UTC_TIMESTAMP(3) WHERE id = ${row.id}`;
  await tx.stockMovement.create({
    data: {
      inventoryId: row.id,
      type: input.mode === "add" ? "RECEIVE" : "ADJUSTMENT",
      quantity: delta,
      onHandAfter: next,
      reservedAfter: reserved,
      referenceType: input.mode === "add" ? "PURCHASE" : "ADJUSTMENT",
      note: input.note,
      createdById: actor.id,
    },
  });
  await refreshProductAggregates(tx, variant.productId);
  return { onHand: next, changed: true };
}

export async function adjustStock(actor: Actor, input: StockAdjustmentInput) {
  return db.$transaction((tx) => recordStockChange(tx, actor, input));
}

export async function setLowStockThreshold(inventoryId: string, threshold: number) {
  const updated = await db.inventory.updateMany({ where: { id: inventoryId }, data: { lowStockThreshold: threshold } });
  if (!updated.count) throw new AppError("NOT_FOUND", "Stock record not found.");
}

/** Variant stock list for one warehouse (default warehouse when none chosen). */
export async function listStock(query: StockListQuery) {
  const warehouse = query.warehouse
    ? await db.warehouse.findFirst({ where: { id: query.warehouse, deletedAt: null }, select: { id: true, name: true } })
    : await db.warehouse.findFirst({ where: { isDefault: true, deletedAt: null }, select: { id: true, name: true } });
  if (!warehouse) return { warehouse: null, items: [], total: 0, page: 1, pageCount: 1 };

  const search = query.q ? `%${query.q.replace(/[%_\\]/g, "\\$&")}%` : null;
  const statusFilter =
    query.status === "out"
      ? Prisma.sql`AND COALESCE(i.on_hand - i.reserved, 0) <= 0`
      : query.status === "low"
        ? Prisma.sql`AND COALESCE(i.on_hand - i.reserved, 0) > 0 AND COALESCE(i.on_hand - i.reserved, 0) <= COALESCE(i.low_stock_threshold, 5)`
        : Prisma.empty;
  const base = Prisma.sql`
    FROM product_variants v
    JOIN products p ON p.id = v.product_id
    LEFT JOIN inventories i ON i.variant_id = v.id AND i.warehouse_id = ${warehouse.id}
    WHERE v.deleted_at IS NULL AND p.deleted_at IS NULL AND p.status <> 'ARCHIVED'
      ${search ? Prisma.sql`AND (p.name LIKE ${search} OR v.sku LIKE ${search})` : Prisma.empty}
      ${statusFilter}`;

  const [{ total }] = await db.$queryRaw<{ total: bigint }[]>`SELECT COUNT(*) AS total ${base}`;
  const rows = await db.$queryRaw<
    { variant_id: string; product_id: string; product_name: string; variant_name: string | null; sku: string; is_active: number; inventory_id: string | null; on_hand: number | null; reserved: number | null; threshold: number | null }[]
  >`SELECT v.id AS variant_id, p.id AS product_id, p.name AS product_name, v.name AS variant_name, v.sku, v.is_active,
            i.id AS inventory_id, i.on_hand, i.reserved, i.low_stock_threshold AS threshold
     ${base}
     ORDER BY p.name ASC, v.position ASC
     LIMIT ${STOCK_PAGE_SIZE} OFFSET ${(query.page - 1) * STOCK_PAGE_SIZE}`;

  const count = Number(total);
  return {
    warehouse,
    total: count,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(count / STOCK_PAGE_SIZE)),
    items: rows.map((row) => {
      const onHand = Number(row.on_hand ?? 0);
      const reserved = Number(row.reserved ?? 0);
      return {
        variantId: row.variant_id, productId: row.product_id, productName: row.product_name, variantName: row.variant_name,
        sku: row.sku, isActive: Number(row.is_active) === 1, inventoryId: row.inventory_id, onHand, reserved,
        available: onHand - reserved, threshold: Number(row.threshold ?? 5),
      };
    }),
  };
}

/** Latest ledger entries for a product's variants. */
export async function getRecentMovements(productId: string, take = 15) {
  const rows = await db.stockMovement.findMany({
    where: { inventory: { variant: { productId } } },
    orderBy: { createdAt: "desc" },
    take,
    include: {
      inventory: { select: { variant: { select: { sku: true } }, warehouse: { select: { name: true } } } },
      createdBy: { select: { email: true, profile: { select: { firstName: true } } } },
    },
  });
  return rows.map((row) => ({
    id: row.id, type: row.type, quantity: row.quantity, onHandAfter: row.onHandAfter, note: row.note, createdAt: row.createdAt,
    sku: row.inventory.variant.sku, warehouse: row.inventory.warehouse.name,
    by: row.createdBy?.profile?.firstName ?? row.createdBy?.email ?? "System",
  }));
}
