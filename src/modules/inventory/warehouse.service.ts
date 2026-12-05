import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { auditAdmin, type Actor } from "@/lib/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { refreshProductAggregates } from "@/modules/catalog/product-aggregates";
import type { WarehouseInput } from "@/modules/inventory/warehouse.schemas";

const live = { deletedAt: null } as const;

export async function listWarehouses() {
  const rows = await db.warehouse.findMany({
    where: live,
    orderBy: [{ isDefault: "desc" }, { priority: "asc" }, { name: "asc" }],
    include: { state: { select: { name: true } }, _count: { select: { inventories: true } } },
  });
  return rows.map((row) => ({ ...row, stateName: row.state.name, stockLines: row._count.inventories }));
}

export async function getWarehouse(id: string) {
  return db.warehouse.findFirst({ where: { id, ...live } });
}

export async function getStateOptions() {
  return db.state.findMany({ where: { countryCode: "IN", isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, gstStateCode: true } });
}

/** Active warehouses for stock forms, default first. */
export async function getActiveWarehouses() {
  return db.warehouse.findMany({
    where: { ...live, isActive: true },
    orderBy: [{ isDefault: "desc" }, { priority: "asc" }, { name: "asc" }],
    select: { id: true, code: true, name: true, isDefault: true },
  });
}

async function assertGstinMatchesState(tx: Prisma.TransactionClient, input: WarehouseInput) {
  if (input.isDefault && !input.isActive) {
    throw new AppError("VALIDATION", "The default warehouse must be active.", { isActive: ["The default warehouse must be active"] });
  }
  const state = await tx.state.findUnique({ where: { id: input.stateId }, select: { gstStateCode: true } });
  if (!state) throw new AppError("VALIDATION", "Choose a state.", { stateId: ["Choose a state"] });
  if (input.gstin && state.gstStateCode && !input.gstin.startsWith(state.gstStateCode)) {
    throw new AppError("VALIDATION", `A GSTIN for this state starts with ${state.gstStateCode}.`, { gstin: [`Should start with ${state.gstStateCode}`] });
  }
}

function duplicateCode(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError("CONFLICT", "Another warehouse already uses this code.", { code: ["Already in use"] });
  }
  throw error;
}

/** Exactly one default warehouse: the first one created becomes the default automatically. */
export async function createWarehouse(actor: Actor, input: WarehouseInput) {
  try {
    return await db.$transaction(async (tx) => {
      await assertGstinMatchesState(tx, input);
      const isFirst = (await tx.warehouse.count({ where: live })) === 0;
      const isDefault = isFirst || input.isDefault;
      if (isDefault) await tx.warehouse.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      const warehouse = await tx.warehouse.create({ data: { ...input, countryCode: "IN", isDefault, isActive: isFirst ? true : input.isActive }, select: { id: true } });
      await auditAdmin(tx, actor, { action: "warehouse.created", entityType: "warehouse", entityId: warehouse.id, after: { code: input.code, name: input.name } });
      return warehouse;
    });
  } catch (error) {
    duplicateCode(error);
  }
}

export async function updateWarehouse(actor: Actor, id: string, input: WarehouseInput) {
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.warehouse.findFirst({ where: { id, ...live } });
      if (!existing) throw new AppError("NOT_FOUND", "This warehouse no longer exists.");
      await assertGstinMatchesState(tx, input);
      if (existing.isDefault && !input.isDefault) {
        throw new AppError("VALIDATION", "Make another warehouse the default instead of unticking this one.", { isDefault: ["One warehouse must be the default"] });
      }
      if (existing.isDefault && !input.isActive) throw new AppError("VALIDATION", "The default warehouse cannot be deactivated.");
      if (input.isDefault && !existing.isDefault) await tx.warehouse.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      await tx.warehouse.update({ where: { id }, data: input });
      if (existing.isActive !== input.isActive) {
        // Stock in this warehouse starts or stops counting towards "in stock".
        const affected = await tx.inventory.findMany({ where: { warehouseId: id }, select: { variant: { select: { productId: true } } } });
        for (const productId of new Set(affected.map((row) => row.variant.productId))) await refreshProductAggregates(tx, productId);
      }
      await auditAdmin(tx, actor, {
        action: "warehouse.updated", entityType: "warehouse", entityId: id,
        before: { code: existing.code, name: existing.name, isDefault: existing.isDefault, isActive: existing.isActive },
        after: { code: input.code, name: input.name, isDefault: input.isDefault, isActive: input.isActive },
      });
    });
  } catch (error) {
    duplicateCode(error);
  }
}
