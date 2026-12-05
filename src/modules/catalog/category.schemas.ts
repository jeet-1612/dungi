import { z } from "zod";

import { checkbox, intInRange, optionalId, optionalSlug, optionalText, requiredText } from "@/lib/validation";

export const categoryInputSchema = z.object({
  name: requiredText(150, "Enter a category name"),
  slug: optionalSlug,
  parentId: optionalId,
  description: optionalText(5000),
  sortOrder: intInRange(0, 100000).default(0),
  isActive: checkbox,
  isFeatured: checkbox,
  metaTitle: optionalText(255),
  metaDescription: optionalText(500),
});

export type CategoryInput = z.infer<typeof categoryInputSchema>;

export const categoryListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  status: z.enum(["all", "active", "inactive"]).catch("all"),
  page: z.coerce.number().int().min(1).max(10000).catch(1),
});
