import { z } from "zod";

import { checkbox, intInRange, optionalText, requiredText } from "@/lib/validation";

export const warehouseInputSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, "Use 2–30 characters")
    .max(30, "Use 2–30 characters")
    .regex(/^[A-Z0-9-]+$/, "Use capital letters, numbers and hyphens, e.g. MAIN"),
  name: requiredText(150, "Enter a name, e.g. Main store"),
  contactName: optionalText(150),
  phone: z
    .string()
    .trim()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || /^\+?[0-9 -]{7,20}$/.test(value), "Enter a valid phone number"),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || z.email().safeParse(value).success, "Enter a valid email"),
  line1: requiredText(255, "Enter the address"),
  line2: optionalText(255),
  city: requiredText(100, "Enter the city"),
  stateId: z.coerce.number({ error: "Choose a state" }).int().positive("Choose a state"),
  postalCode: z.string().trim().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit PIN code"),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .optional()
    .transform((value) => value || null)
    .refine((value) => value === null || /^[0-9]{2}[A-Z0-9]{13}$/.test(value), "Enter a 15-character GSTIN"),
  priority: intInRange(0, 1000).default(0),
  isDefault: checkbox,
  isActive: checkbox,
});
export type WarehouseInput = z.infer<typeof warehouseInputSchema>;
