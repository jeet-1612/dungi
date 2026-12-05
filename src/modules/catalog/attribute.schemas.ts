import { z } from "zod";

import { checkbox, intInRange, requiredText } from "@/lib/validation";

export const attributeInputSchema = z.object({
  name: requiredText(100, "Enter a name, e.g. Size"),
  type: z.enum(["SELECT", "COLOR", "TEXT"]).default("SELECT"),
  isVariantAxis: checkbox,
  isFilterable: checkbox,
  sortOrder: intInRange(0, 100000).default(0),
});
export type AttributeInput = z.infer<typeof attributeInputSchema>;

export const attributeValueInputSchema = z.object({
  value: requiredText(150, "Enter a value, e.g. M"),
  colorHex: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || /^#[0-9a-fA-F]{6}$/.test(value), "Use a colour like #650D32"),
  sortOrder: intInRange(0, 100000).optional(),
});
export type AttributeValueInput = z.infer<typeof attributeValueInputSchema>;
