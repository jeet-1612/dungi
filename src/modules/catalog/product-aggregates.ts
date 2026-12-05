import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * Keeps the denormalized listing columns on `products` correct:
 * min_price / max_price over active variants, and in_stock = any active
 * variant with available stock (on hand minus reserved) in an active warehouse.
 * Call inside the same transaction as any variant, price or stock change.
 *
 * The product row is locked first so concurrent changes to one product
 * serialize, and the reads below are locking reads (FOR SHARE), which see the
 * latest committed data rather than this transaction's older snapshot.
 */
export async function refreshProductAggregates(tx: Prisma.TransactionClient, productId: string) {
  await tx.$queryRaw`SELECT id FROM products WHERE id = ${productId} FOR UPDATE`;

  const [prices] = await tx.$queryRaw<{ min_price: unknown; max_price: unknown }[]>`
    SELECT MIN(price) AS min_price, MAX(price) AS max_price
    FROM product_variants
    WHERE product_id = ${productId} AND is_active = 1 AND deleted_at IS NULL
    FOR SHARE`;
  const available = await tx.$queryRaw<{ one: number }[]>`
    SELECT 1 AS one
    FROM inventories i
    JOIN product_variants v ON v.id = i.variant_id
    JOIN warehouses w ON w.id = i.warehouse_id
    WHERE v.product_id = ${productId}
      AND v.is_active = 1 AND v.deleted_at IS NULL
      AND w.is_active = 1 AND w.deleted_at IS NULL
      AND i.on_hand > i.reserved
    LIMIT 1
    FOR SHARE`;

  await tx.$executeRaw`
    UPDATE products
    SET min_price = ${String(prices?.min_price ?? 0)}, max_price = ${String(prices?.max_price ?? 0)},
        in_stock = ${available.length > 0}, updated_at = UTC_TIMESTAMP(3)
    WHERE id = ${productId}`;
}
