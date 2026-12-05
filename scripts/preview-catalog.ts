/**
 * Loads the sample catalogue from the original static site into the TEST
 * database so the storefront design can be reviewed with content.
 * Never runs against any database whose name does not end with "_test".
 * Idempotent (upserts by slug / SKU).
 *
 * Usage: npm run preview:catalog
 */
import "dotenv/config";

import { PrismaClient } from "../src/generated/prisma/client";
import { createDbAdapter } from "../src/lib/db-config";

const url = process.env.TEST_DATABASE_URL;
if (!url) throw new Error("TEST_DATABASE_URL is not set in .env");
const databaseName = decodeURIComponent(new URL(url).pathname.slice(1));
if (!databaseName.endsWith("_test")) throw new Error(`Refusing to write preview data to "${databaseName}".`);

const db = new PrismaClient({
  adapter: createDbAdapter({ url, poolSize: 2, allowPublicKeyRetrieval: process.env.DATABASE_ALLOW_PUBLIC_KEY_RETRIEVAL === "true" }),
});

const CATEGORIES = ["Sarees", "Kurtis", "Suits", "Dresses", "Leggings", "Bags & Accessories"];

const PRODUCTS = [
  { name: "Royal Banarasi Silk Zari Weaving Saree", category: "Sarees", price: 1299, mrp: 2499, sku: "SC-SR101" },
  { name: "Floral Chikankari Embroidered Cotton Kurti", category: "Kurtis", price: 599, mrp: 1099, sku: "SC-KR204" },
  { name: "Designer Anarkali Suit Set with Dupatta", category: "Suits", price: 1499, mrp: 2799, sku: "SC-ST308" },
  { name: "Georgette Ruffles Midi Party Dress", category: "Dresses", price: 849, mrp: 1599, sku: "SC-DR412" },
  { name: "4-Way Stretch Ankle Length Churidar Leggings", category: "Leggings", price: 299, mrp: 549, sku: "SC-LG502" },
  { name: "Bridal Zardozi Handcrafted Potli Clutch Bag", category: "Bags & Accessories", price: 499, mrp: 999, sku: "SC-BG609" },
  { name: "Kanjeevaram Style Festive Tissue Silk Saree", category: "Sarees", price: 1699, mrp: 3199, sku: "SC-SR115" },
  { name: "Bandhani Printed Rayon Kurti & Palazzo Set", category: "Kurtis", price: 799, mrp: 1499, sku: "SC-KR219" },
];

const slugify = (value: string) => value.toLowerCase().replace(/&/g, "and").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  console.log(`Loading preview catalogue into "${databaseName}"`);
  const categoryIds = new Map<string, string>();
  for (const [index, name] of CATEGORIES.entries()) {
    const slug = slugify(name);
    const category = await db.category.upsert({
      where: { slug },
      create: { name, slug, sortOrder: index, isFeatured: true },
      update: {},
      select: { id: true },
    });
    categoryIds.set(name, category.id);
  }

  for (const [index, item] of PRODUCTS.entries()) {
    const slug = slugify(item.name);
    const publishedAt = new Date(Date.now() - index * 60_000);
    const product = await db.product.upsert({
      where: { slug },
      create: {
        name: item.name,
        slug,
        status: "ACTIVE",
        isFeatured: true,
        inStock: true,
        minPrice: item.price,
        maxPrice: item.price,
        publishedAt,
        categories: { create: { categoryId: categoryIds.get(item.category)!, isPrimary: true } },
        variants: { create: { sku: item.sku, price: item.price, compareAtPrice: item.mrp, isDefault: true } },
      },
      update: {},
      select: { id: true },
    });
    void product;
  }
  console.log(`  ${CATEGORIES.length} categories, ${PRODUCTS.length} products present`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
