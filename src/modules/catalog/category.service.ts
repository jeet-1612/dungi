import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { writeAuditLog } from "@/lib/audit";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { toSlug } from "@/lib/validation";
import type { CategoryInput } from "@/modules/catalog/category.schemas";

/** Who is making a change (for audit logs). */
export interface Actor {
  id: string;
  email: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export const CATEGORY_PAGE_SIZE = 20;
const MAX_DEPTH = 3; // e.g. Women > Sarees > Silk Sarees

const live = { deletedAt: null } as const;

function audit(actor: Actor, action: string, entityId: string, extra: { before?: Prisma.InputJsonValue; after?: Prisma.InputJsonValue }, tx: Prisma.TransactionClient) {
  return writeAuditLog(
    {
      actorId: actor.id, actorEmail: actor.email, actorType: "STAFF", category: "ADMIN_ACTIVITY",
      action, entityType: "category", entityId, ipAddress: actor.ipAddress, userAgent: actor.userAgent, ...extra,
    },
    tx,
  );
}

function snapshot(category: { name: string; slug: string; parentId: string | null; isActive: boolean; isFeatured: boolean; sortOrder: number }) {
  const { name, slug, parentId, isActive, isFeatured, sortOrder } = category;
  return { name, slug, parentId, isActive, isFeatured, sortOrder };
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export async function listCategories(query: { q?: string; status: "all" | "active" | "inactive"; page: number }) {
  const where: Prisma.CategoryWhereInput = {
    ...live,
    ...(query.q ? { OR: [{ name: { contains: query.q } }, { slug: { contains: query.q } }] } : {}),
    ...(query.status === "active" ? { isActive: true } : query.status === "inactive" ? { isActive: false } : {}),
  };
  const [total, rows] = await Promise.all([
    db.category.count({ where }),
    db.category.findMany({
      where,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      skip: (query.page - 1) * CATEGORY_PAGE_SIZE,
      take: CATEGORY_PAGE_SIZE,
      select: {
        id: true, name: true, slug: true, isActive: true, isFeatured: true, sortOrder: true, updatedAt: true,
        parent: { select: { name: true } },
        _count: { select: { productCategories: true, children: { where: live } } },
      },
    }),
  ]);
  return {
    total,
    page: query.page,
    pageCount: Math.max(1, Math.ceil(total / CATEGORY_PAGE_SIZE)),
    items: rows.map((row) => ({
      id: row.id, name: row.name, slug: row.slug, isActive: row.isActive, isFeatured: row.isFeatured,
      sortOrder: row.sortOrder, updatedAt: row.updatedAt, parentName: row.parent?.name ?? null,
      productCount: row._count.productCategories, childCount: row._count.children,
    })),
  };
}

export async function getCategory(id: string) {
  return db.category.findFirst({ where: { id, ...live } });
}

/** All categories as indented options for parent/category pickers. */
export async function getCategoryOptions(): Promise<{ id: string; label: string; depth: number; isActive: boolean }[]> {
  const rows = await db.category.findMany({
    where: live,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    select: { id: true, name: true, parentId: true, isActive: true },
  });
  const byParent = new Map<string | null, typeof rows>();
  for (const row of rows) byParent.set(row.parentId, [...(byParent.get(row.parentId) ?? []), row]);
  const result: { id: string; label: string; depth: number; isActive: boolean }[] = [];
  const visit = (parentId: string | null, depth: number, prefix: string) => {
    for (const row of byParent.get(parentId) ?? []) {
      const label = prefix ? `${prefix} › ${row.name}` : row.name;
      result.push({ id: row.id, label, depth, isActive: row.isActive });
      visit(row.id, depth + 1, label);
    }
  };
  visit(null, 0, "");
  return result;
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

async function uniqueSlug(tx: Prisma.TransactionClient, base: string, excludeId?: string): Promise<string> {
  const root = base || "category";
  for (let attempt = 0; attempt < 50; attempt++) {
    const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
    const clash = await tx.category.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!clash || clash.id === excludeId) return candidate;
  }
  throw new AppError("CONFLICT", "Could not generate a unique URL for this category. Enter one manually.");
}

/** Ensures the parent exists and that the tree stays acyclic and shallow. */
async function assertValidParent(tx: Prisma.TransactionClient, categoryId: string | null, parentId: string | null) {
  if (!parentId) return;
  if (parentId === categoryId) throw new AppError("VALIDATION", "A category cannot be its own parent.", { parentId: ["Choose a different parent"] });

  let depth = 1;
  let cursor: string | null = parentId;
  while (cursor) {
    const node: { id: string; parentId: string | null } | null = await tx.category.findFirst({ where: { id: cursor, ...live }, select: { id: true, parentId: true } });
    if (!node) throw new AppError("VALIDATION", "The selected parent category does not exist.", { parentId: ["Choose a different parent"] });
    if (node.id === categoryId) {
      throw new AppError("VALIDATION", "A category cannot be moved inside one of its own subcategories.", { parentId: ["Choose a different parent"] });
    }
    depth++;
    cursor = node.parentId;
  }
  if (depth > MAX_DEPTH) {
    throw new AppError("VALIDATION", `Categories can be nested at most ${MAX_DEPTH} levels deep.`, { parentId: ["Choose a higher-level parent"] });
  }
}

function slugConflict(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    throw new AppError("CONFLICT", "Another category already uses this URL.", { slug: ["Already in use: choose another"] });
  }
  throw error;
}

export async function createCategory(actor: Actor, input: CategoryInput) {
  try {
    return await db.$transaction(async (tx) => {
      await assertValidParent(tx, null, input.parentId);
      if (input.slug && (await tx.category.findUnique({ where: { slug: input.slug }, select: { id: true } }))) {
        throw new AppError("CONFLICT", "Another category already uses this URL.", { slug: ["Already in use: choose another"] });
      }
      const slug = input.slug ?? (await uniqueSlug(tx, toSlug(input.name)));
      const category = await tx.category.create({
        data: {
          name: input.name, slug, parentId: input.parentId, description: input.description, sortOrder: input.sortOrder,
          isActive: input.isActive, isFeatured: input.isFeatured, metaTitle: input.metaTitle, metaDescription: input.metaDescription,
        },
      });
      await audit(actor, "category.created", category.id, { after: snapshot(category) }, tx);
      return { id: category.id };
    });
  } catch (error) {
    slugConflict(error);
  }
}

export async function updateCategory(actor: Actor, id: string, input: CategoryInput) {
  try {
    return await db.$transaction(async (tx) => {
      const existing = await tx.category.findFirst({ where: { id, ...live } });
      if (!existing) throw new AppError("NOT_FOUND", "This category no longer exists.");
      await assertValidParent(tx, id, input.parentId);
      const slug = input.slug ?? (await uniqueSlug(tx, toSlug(input.name), id));
      if (slug !== existing.slug) {
        const clash = await tx.category.findUnique({ where: { slug }, select: { id: true } });
        if (clash && clash.id !== id) throw new AppError("CONFLICT", "Another category already uses this URL.", { slug: ["Already in use: choose another"] });
      }
      const updated = await tx.category.update({
        where: { id },
        data: {
          name: input.name, slug, parentId: input.parentId, description: input.description, sortOrder: input.sortOrder,
          isActive: input.isActive, isFeatured: input.isFeatured, metaTitle: input.metaTitle, metaDescription: input.metaDescription,
        },
      });
      await audit(actor, "category.updated", id, { before: snapshot(existing), after: snapshot(updated) }, tx);
      return { id };
    });
  } catch (error) {
    slugConflict(error);
  }
}

export async function setCategoryActive(actor: Actor, id: string, isActive: boolean) {
  await db.$transaction(async (tx) => {
    const existing = await tx.category.findFirst({ where: { id, ...live }, select: { isActive: true } });
    if (!existing) throw new AppError("NOT_FOUND", "This category no longer exists.");
    if (existing.isActive === isActive) return;
    await tx.category.update({ where: { id }, data: { isActive } });
    await audit(actor, isActive ? "category.activated" : "category.deactivated", id, { before: { isActive: existing.isActive }, after: { isActive } }, tx);
  });
}

/** What still references a category (deleting is blocked while any of these exist). */
export async function getCategoryUsage(id: string, client: Prisma.TransactionClient | typeof db = db) {
  const [products, children, menuItems, coupons, discounts] = await Promise.all([
    client.productCategory.count({ where: { categoryId: id } }),
    client.category.count({ where: { parentId: id, ...live } }),
    client.menuItem.count({ where: { categoryId: id } }),
    client.couponCategory.count({ where: { categoryId: id } }),
    client.discountCategory.count({ where: { categoryId: id } }),
  ]);
  return { products, children, menuItems, coupons, discounts };
}

function describeUsage(usage: Awaited<ReturnType<typeof getCategoryUsage>>): string[] {
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;
  return [
    usage.products && plural(usage.products, "product"),
    usage.children && plural(usage.children, "subcategory").replace("subcategorys", "subcategories"),
    usage.menuItems && plural(usage.menuItems, "menu link"),
    usage.coupons && plural(usage.coupons, "coupon"),
    usage.discounts && plural(usage.discounts, "discount"),
  ].filter((part): part is string => Boolean(part));
}

/**
 * Permanently deletes an unused category. Anything still linked to it blocks
 * the delete; the message tells the user to deactivate it instead.
 */
export async function deleteCategory(actor: Actor, id: string) {
  await db.$transaction(async (tx) => {
    const existing = await tx.category.findFirst({ where: { id, ...live } });
    if (!existing) throw new AppError("NOT_FOUND", "This category no longer exists.");
    // Lock the row so nothing can be attached to it between the check and the delete.
    await tx.$queryRaw`SELECT id FROM categories WHERE id = ${id} FOR UPDATE`;
    const usage = describeUsage(await getCategoryUsage(id, tx));
    if (usage.length) {
      throw new AppError("CONFLICT", `“${existing.name}” is used by ${usage.join(", ")}. Deactivate it instead, or move those items first.`);
    }
    await tx.category.delete({ where: { id } });
    await audit(actor, "category.deleted", id, { before: snapshot(existing) }, tx);
  });
}
