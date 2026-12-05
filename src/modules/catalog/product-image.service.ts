import "server-only";

import { auditAdmin, type Actor } from "@/lib/actor";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

/**
 * Manages a product's existing photos (order, cover photo, alt text, removal).
 * Uploading new photos is added with the Cloudinary integration; removing a
 * photo here detaches it from the product (the Cloudinary file is deleted by
 * that integration once connected).
 */

async function imageOrThrow(imageId: string) {
  const image = await db.productImage.findUnique({ where: { id: imageId } });
  if (!image) throw new AppError("NOT_FOUND", "This photo no longer exists.");
  return image;
}

export async function setPrimaryImage(actor: Actor, imageId: string) {
  const image = await imageOrThrow(imageId);
  await db.$transaction(async (tx) => {
    await tx.productImage.updateMany({ where: { productId: image.productId }, data: { isPrimary: false } });
    await tx.productImage.update({ where: { id: imageId }, data: { isPrimary: true } });
    await auditAdmin(tx, actor, { action: "product.image_primary", entityType: "product", entityId: image.productId, after: { imageId } });
  });
}

export async function updateImageAlt(actor: Actor, imageId: string, altText: string | null) {
  const image = await imageOrThrow(imageId);
  await db.productImage.update({ where: { id: imageId }, data: { altText } });
  void actor;
  return image.productId;
}

/** Moves a photo one place earlier or later. */
export async function moveImage(actor: Actor, imageId: string, direction: "up" | "down") {
  const image = await imageOrThrow(imageId);
  await db.$transaction(async (tx) => {
    const images = await tx.productImage.findMany({ where: { productId: image.productId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }], select: { id: true } });
    const index = images.findIndex((row) => row.id === imageId);
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= images.length) return;
    [images[index], images[target]] = [images[target]!, images[index]!];
    for (const [position, row] of images.entries()) await tx.productImage.update({ where: { id: row.id }, data: { position } });
    await auditAdmin(tx, actor, { action: "product.image_reordered", entityType: "product", entityId: image.productId });
  });
}

export async function removeImage(actor: Actor, imageId: string) {
  const image = await imageOrThrow(imageId);
  await db.$transaction(async (tx) => {
    await tx.productImage.delete({ where: { id: imageId } });
    if (image.isPrimary) {
      const next = await tx.productImage.findFirst({ where: { productId: image.productId }, orderBy: { position: "asc" }, select: { id: true } });
      if (next) await tx.productImage.update({ where: { id: next.id }, data: { isPrimary: true } });
    }
    await auditAdmin(tx, actor, { action: "product.image_removed", entityType: "product", entityId: image.productId, before: { url: image.url, publicId: image.publicId } });
  });
}
