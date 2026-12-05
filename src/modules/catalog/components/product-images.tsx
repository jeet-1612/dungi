"use client";

import { ArrowDown, ArrowUp, ImageOff, Loader2, Star, Trash2 } from "lucide-react";
import Image from "next/image";
import { useState, useTransition } from "react";

import { Badge, Panel } from "@/components/admin/admin-ui";
import { moveImageAction, removeImageAction, setPrimaryImageAction, updateImageAltAction } from "@/modules/catalog/product.actions";

export interface ProductImageItem {
  id: string;
  url: string;
  altText: string | null;
  isPrimary: boolean;
}

const iconButton =
  "inline-grid size-8 place-items-center rounded-lg border border-border bg-white text-foreground/70 transition-colors hover:border-wine/40 hover:text-wine disabled:opacity-40";

/** Photo order, cover photo, alt text and removal. Uploading arrives with Cloudinary. */
export function ProductImages({ productName, images, canEdit, uploadsEnabled }: { productName: string; images: ProductImageItem[]; canEdit: boolean; uploadsEnabled: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (task: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      setError(null);
      const result = await task();
      if (!result.ok) setError(result.message ?? "Something went wrong.");
    });

  return (
    <Panel title="Photos" description="The cover photo is shown on product cards. Use clear photos on a plain background, at least 1200 px tall.">
      {!uploadsEnabled && (
        <p className="mb-4 rounded-lg border border-gold/30 bg-cream px-3 py-2 text-sm text-[#7a5a1c]">
          Photo uploads switch on once your Cloudinary account keys are added to the server settings (.env). Until then the website shows a branded placeholder.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {images.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-gold/40 bg-cream px-6 py-10 text-center text-sm text-muted-foreground">
          <ImageOff className="size-6 text-gold" aria-hidden />
          No photos yet.
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {images.map((image, index) => (
            <li key={image.id} className="overflow-hidden rounded-xl border border-border bg-white">
              <div className="relative aspect-[3/4] bg-cream">
                <Image src={image.url} alt={image.altText ?? productName} fill sizes="(min-width: 640px) 200px, 45vw" className="object-cover" />
                {image.isPrimary && (
                  <span className="absolute top-2 left-2">
                    <Badge tone="gold">Cover</Badge>
                  </span>
                )}
              </div>
              {canEdit && (
                <div className="space-y-2 p-2">
                  <input
                    aria-label="Photo description (alt text)"
                    defaultValue={image.altText ?? ""}
                    placeholder="Describe the photo"
                    maxLength={255}
                    onBlur={(event) => {
                      if (event.target.value !== (image.altText ?? "")) run(() => updateImageAltAction(image.id, event.target.value));
                    }}
                    className="h-8 w-full rounded-md border border-input px-2 text-xs outline-none focus:border-wine"
                  />
                  <div className="flex items-center gap-1">
                    <button type="button" className={iconButton} disabled={pending || image.isPrimary} onClick={() => run(() => setPrimaryImageAction(image.id))} aria-label="Make cover photo" title="Make cover photo">
                      <Star className="size-3.5" />
                    </button>
                    <button type="button" className={iconButton} disabled={pending || index === 0} onClick={() => run(() => moveImageAction(image.id, "up"))} aria-label="Move earlier" title="Move earlier">
                      <ArrowUp className="size-3.5" />
                    </button>
                    <button type="button" className={iconButton} disabled={pending || index === images.length - 1} onClick={() => run(() => moveImageAction(image.id, "down"))} aria-label="Move later" title="Move later">
                      <ArrowDown className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className={`${iconButton} ml-auto hover:border-destructive/40 hover:text-destructive`}
                      disabled={pending}
                      onClick={() => window.confirm("Remove this photo from the product?") && run(() => removeImageAction(image.id))}
                      aria-label="Remove photo"
                      title="Remove"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                    {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
