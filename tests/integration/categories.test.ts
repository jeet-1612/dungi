import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { categoryInputSchema, type CategoryInput } from "@/modules/catalog/category.schemas";
import {
  createCategory,
  deleteCategory,
  getCategoryOptions,
  listCategories,
  setCategoryActive,
  updateCategory,
  type Actor,
} from "@/modules/catalog/category.service";
import { cleanupTestData, createUser, testActor, uniqueName } from "../support/factories";

let actor: Actor;

beforeAll(async () => {
  actor = testActor(await createUser({ type: "STAFF" }));
});
afterAll(cleanupTestData);

async function codeOf(promise: Promise<unknown>) {
  return promise.then(
    () => "ok",
    (error: unknown) => (error instanceof AppError ? error.code : `unexpected: ${String(error)}`),
  );
}

/** Parses through the real form schema, exactly as the server action does. */
function input(values: Record<string, string>): CategoryInput {
  return categoryInputSchema.parse({ isActive: "on", ...values });
}

describe("category form schema", () => {
  it("treats empty optional fields as null and checkboxes as booleans", () => {
    const parsed = categoryInputSchema.parse({ name: "  Silk Sarees ", slug: "", parentId: "", sortOrder: "3" });
    expect(parsed).toMatchObject({ name: "Silk Sarees", slug: null, parentId: null, sortOrder: 3, isActive: false, isFeatured: false });
  });

  it("rejects bad slugs, bad ids and negative order", () => {
    const result = categoryInputSchema.safeParse({ name: "X", slug: "Bad Slug!", parentId: "nope", sortOrder: "-1" });
    expect(result.success).toBe(false);
    const fields = result.error!.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(["slug", "parentId", "sortOrder"]));
  });
});

describe("category management", () => {
  it("creates a category with a generated URL, audited", async () => {
    const name = uniqueName("Silk & Cotton");
    const { id } = await createCategory(actor, input({ name }));
    const category = await db.category.findUniqueOrThrow({ where: { id } });
    expect(category.slug).toMatch(/^it-silk-and-cotton-[a-f0-9]{8}$/);
    expect(category.isActive).toBe(true);
    expect(await db.auditLog.count({ where: { entityId: id, action: "category.created", actorId: actor.id } })).toBe(1);
  });

  it("generates a unique URL when the name repeats, and rejects a chosen URL already in use", async () => {
    const name = uniqueName("Twin");
    const first = await createCategory(actor, input({ name }));
    const second = await createCategory(actor, input({ name }));
    const [a, b] = await db.category.findMany({ where: { id: { in: [first.id, second.id] } }, orderBy: { createdAt: "asc" } });
    expect(b!.slug).toBe(`${a!.slug}-2`);
    expect(await codeOf(createCategory(actor, input({ name: uniqueName("Other"), slug: a!.slug })))).toBe("CONFLICT");
    expect(await codeOf(updateCategory(actor, second.id, input({ name, slug: a!.slug })))).toBe("CONFLICT");
  });

  it("edits a category and records before/after in the audit log", async () => {
    const { id } = await createCategory(actor, input({ name: uniqueName("Before") }));
    const newName = uniqueName("After");
    await updateCategory(actor, id, input({ name: newName, slug: newName, sortOrder: "7", isFeatured: "on" }));
    const category = await db.category.findUniqueOrThrow({ where: { id } });
    expect(category).toMatchObject({ name: newName, slug: newName.toLowerCase(), sortOrder: 7, isFeatured: true });
    const log = await db.auditLog.findFirstOrThrow({ where: { entityId: id, action: "category.updated" } });
    expect((log.after as { name: string }).name).toBe(newName);
  });

  it("prevents cycles and nesting deeper than three levels", async () => {
    const top = await createCategory(actor, input({ name: uniqueName("Top") }));
    const middle = await createCategory(actor, input({ name: uniqueName("Middle"), parentId: top.id }));
    const leaf = await createCategory(actor, input({ name: uniqueName("Leaf"), parentId: middle.id }));

    const topName = (await db.category.findUniqueOrThrow({ where: { id: top.id } })).name;
    expect(await codeOf(updateCategory(actor, top.id, input({ name: topName, parentId: top.id })))).toBe("VALIDATION");
    expect(await codeOf(updateCategory(actor, top.id, input({ name: topName, parentId: leaf.id })))).toBe("VALIDATION");
    expect(await codeOf(createCategory(actor, input({ name: uniqueName("TooDeep"), parentId: leaf.id })))).toBe("VALIDATION");

    const options = await getCategoryOptions();
    expect(options.find((option) => option.id === leaf.id)?.depth).toBe(2);
    expect(options.find((option) => option.id === leaf.id)?.label).toContain(" › ");
  });

  it("activates and deactivates", async () => {
    const { id } = await createCategory(actor, input({ name: uniqueName("Toggle") }));
    await setCategoryActive(actor, id, false);
    expect((await db.category.findUniqueOrThrow({ where: { id } })).isActive).toBe(false);
    await setCategoryActive(actor, id, true);
    expect((await db.category.findUniqueOrThrow({ where: { id } })).isActive).toBe(true);
    expect(await db.auditLog.count({ where: { entityId: id, action: { in: ["category.activated", "category.deactivated"] } } })).toBe(2);
  });

  it("deletes an unused category but blocks deleting one with products or subcategories", async () => {
    const unused = await createCategory(actor, input({ name: uniqueName("Unused") }));
    await deleteCategory(actor, unused.id);
    expect(await db.category.count({ where: { id: unused.id } })).toBe(0);
    expect(await db.auditLog.count({ where: { entityId: unused.id, action: "category.deleted" } })).toBe(1);

    const parent = await createCategory(actor, input({ name: uniqueName("Parent") }));
    await createCategory(actor, input({ name: uniqueName("Child"), parentId: parent.id }));
    expect(await codeOf(deleteCategory(actor, parent.id))).toBe("CONFLICT");

    const withProduct = await createCategory(actor, input({ name: uniqueName("WithProduct") }));
    await db.product.create({
      data: { name: "it product", slug: uniqueName("product"), categories: { create: { categoryId: withProduct.id } } },
    });
    const error = await deleteCategory(actor, withProduct.id).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AppError);
    expect((error as AppError).message).toContain("1 product");
    expect(await db.category.count({ where: { id: withProduct.id } })).toBe(1);
  });

  it("lists with search, status filter and pagination", async () => {
    const tag = uniqueName("Listing");
    for (let i = 0; i < 3; i++) await createCategory(actor, input({ name: `${tag} ${i}` }));
    const inactive = await createCategory(actor, input({ name: `${tag} off` }));
    await setCategoryActive(actor, inactive.id, false);

    const all = await listCategories({ q: tag, status: "all", page: 1 });
    expect(all.total).toBe(4);
    expect((await listCategories({ q: tag, status: "inactive", page: 1 })).items.map((item) => item.id)).toEqual([inactive.id]);
    expect((await listCategories({ q: tag, status: "active", page: 1 })).total).toBe(3);
    expect((await listCategories({ q: tag, status: "all", page: 2 })).items).toHaveLength(0);
  });
});
