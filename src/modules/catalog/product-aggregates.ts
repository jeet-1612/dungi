import "server-only";

import type { Prisma } from "@/generated/prisma/client";

/**
 * Keeps the denormalized listing columns on `products` correct:
 * min_price / max_price over active variants, and in_stock = any active
 * variant with available stock (on hand minus reserved) in an active warehouse.
 * Call inside the same transaction as any variant, price or stock change.
 *
 * Done as one UPDATE with subqueries: DML reads the latest committed rows (not
 * this transaction's older snapshot) on both MySQL and TiDB, and the UPDATE
 * locks the product row, so concurrent changes to one product serialize.
 * (Separate SELECT ... FOR SHARE reads would be rejected by TiDB.)
 */
export async function refreshProductAggregates(tx: Prisma.TransactionClient, productId: string) {
  await tx.$executeRaw`
    UPDATE products p
    SET
      p.min_price = COALESCE((
        SELECT MIN(v.price) FROM product_variants v
        WHERE v.product_id = p.id AND v.is_active = 1 AND v.deleted_at IS NULL
      ), 0),
      p.max_price = COALESCE((
        SELECT MAX(v.price) FROM product_variants v
        WHERE v.product_id = p.id AND v.is_active = 1 AND v.deleted_at IS NULL
      ), 0),
      p.in_stock = EXISTS (
        SELECT 1
        FROM inventories i
        JOIN product_variants v ON v.id = i.variant_id
        JOIN warehouses w ON w.id = i.warehouse_id
        WHERE v.product_id = p.id
          AND v.is_active = 1 AND v.deleted_at IS NULL
          AND w.is_active = 1 AND w.deleted_at IS NULL
          AND i.on_hand > i.reserved
      ),
      p.updated_at = UTC_TIMESTAMP(3)
    WHERE p.id = ${productId}`;
}
