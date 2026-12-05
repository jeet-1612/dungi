import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { auditAdmin, type Actor } from "@/lib/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { toSlug } from "@/lib/validation";
import type { AttributeInput, AttributeValueInput } from "@/modules/catalog/attribute.schemas";

/** Attributes (Size, Colour, Fabric…) and their values. Values in use can never be deleted. */

export async function listAttributes() {
  const rows = await db.productAttribute.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      values: {
        orderBy: [{ sortOrder: "asc" }, { value: "asc" }],
        include: { _count: { select: { variantOptions: true, specifications: true } } },
      },
      _count: { select: { variantOptions: true, specifications: true } },
    },
  });
  return rows.map((attribute) => ({
    id: attribute.id,
    name: attribute.name,
    slug: attribute.slug,
    type: attribute.type,
    isVariantAxis: attribute.isVariantAxis,
    isFilterable: attribute.isFilterable,
    sortOrder: attribute.sortOrder,
    usage: attribute._count.variantOptions + attribute._count.specifications,
    values: attribute.values.map((value) => ({
      id: value.id,
      value: value.value,
      colorHex: value.colorHex,
      sortOrder: value.sortOrder,
      usage: value._count.variantOptions + value._count.specifications,
    })),
  }));
}

/** Attributes that can define variants, with values, for the variant forms. */
export async function getVariantAxes() {
  return db.productAttribute.findMany({
    where: { isVariantAxis: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, type: true, values: { orderBy: [{ sortOrder: "asc" }, { value: "asc" }], select: { id: true, value: true, slug: true, colorHex: true } } },
  });
}

function duplicate(error: unknown, message: string, field: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new AppError("CONFLICT", message, { [field]: [message] });
  throw error;
}

export async function createAttribute(actor: Actor, input: AttributeInput) {
  const slug = toSlug(input.name);
  if (!slug) throw new AppError("VALIDATION", "Enter a name with letters or numbers.", { name: ["Enter a valid name"] });
  try {
    return await db.$transaction(async (tx) => {
      const attribute = await tx.productAttribute.create({ data: { ...input, slug }, select: { id: true } });
      await auditAdmin(tx, actor, { action: "attribute.created", entityType: "attribute", entityId: attribute.id, after: { ...input, slug } });
      return attribute;
    });
  } catch (error) {
    duplicate(error, "An attribute with this name already exists.", "name");
  }
}

export async function updateAttribute(actor: Actor, id: string, input: AttributeInput) {
  try {
    await db.$transaction(async (tx) => {
      const existing = await tx.productAttribute.findUnique({ where: { id }, include: { _count: { select: { variantOptions: true } } } });
      if (!existing) throw new AppError("NOT_FOUND", "This attribute no longer exists.");
      if (existing.isVariantAxis && !input.isVariantAxis && existing._count.variantOptions > 0) {
        throw new AppError("CONFLICT", `${existing.name} is used by product variants, so it must stay a variant option.`);
      }
      // The slug is kept stable once created: filters and URLs may depend on it.
      await tx.productAttribute.update({ where: { id }, data: input });
      await auditAdmin(tx, actor, {
        action: "attribute.updated", entityType: "attribute", entityId: id,
        before: { name: existing.name, type: existing.type, isVariantAxis: existing.isVariantAxis, isFilterable: existing.isFilterable, sortOrder: existing.sortOrder },
        after: input,
      });
    });
  } catch (error) {
    duplicate(error, "An attribute with this name already exists.", "name");
  }
}

export async function deleteAttribute(actor: Actor, id: string) {
  await db.$transaction(async (tx) => {
    const existing = await tx.productAttribute.findUnique({ where: { id }, include: { _count: { select: { variantOptions: true, specifications: true } } } });
    if (!existing) throw new AppError("NOT_FOUND", "This attribute no longer exists.");
    const used = existing._count.variantOptions + existing._count.specifications;
    if (used > 0) throw new AppError("CONFLICT", `${existing.name} is used by ${used} product variant${used === 1 ? "" : "s"} or specification${used === 1 ? "" : "s"} and cannot be deleted.`);
    await tx.productAttribute.delete({ where: { id } });
    await auditAdmin(tx, actor, { action: "attribute.deleted", entityType: "attribute", entityId: id, before: { name: existing.name } });
  });
}

export async function addAttributeValue(actor: Actor, attributeId: string, input: AttributeValueInput) {
  const slug = toSlug(input.value) || input.value.toLowerCase();
  try {
    return await db.$transaction(async (tx) => {
      const attribute = await tx.productAttribute.findUnique({ where: { id: attributeId }, select: { id: true, _count: { select: { values: true } } } });
      if (!attribute) throw new AppError("NOT_FOUND", "This attribute no longer exists.");
      const value = await tx.productAttributeValue.create({
        data: { attributeId, value: input.value, slug, colorHex: input.colorHex, sortOrder: input.sortOrder ?? attribute._count.values },
        select: { id: true },
      });
      await auditAdmin(tx, actor, { action: "attribute.value_added", entityType: "attribute", entityId: attributeId, after: { value: input.value } });
      return value;
    });
  } catch (error) {
    duplicate(error, "This value already exists.", "value");
  }
}

export async function deleteAttributeValue(actor: Actor, valueId: string) {
  await db.$transaction(async (tx) => {
    const value = await tx.productAttributeValue.findUnique({ where: { id: valueId }, include: { _count: { select: { variantOptions: true, specifications: true } } } });
    if (!value) throw new AppError("NOT_FOUND", "This value no longer exists.");
    const used = value._count.variantOptions + value._count.specifications;
    if (used > 0) throw new AppError("CONFLICT", `“${value.value}” is used by ${used} product variant${used === 1 ? "" : "s"} and cannot be removed.`);
    await tx.productAttributeValue.delete({ where: { id: valueId } });
    await auditAdmin(tx, actor, { action: "attribute.value_removed", entityType: "attribute", entityId: value.attributeId, before: { value: value.value } });
  });
}
