import { z } from "zod";

/** Shared Zod building blocks for admin forms (FormData sends strings). */

/** HTML checkbox: "on"/"true" when checked, absent when not. */
export const checkbox = z
  .union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal(""), z.boolean()])
  .optional()
  .transform((value) => value === true || value === "on" || value === "true");

/** Trimmed text; empty becomes null. */
export function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters`)
    .optional()
    .transform((value) => (value ? value : null));
}

export function requiredText(max: number, message = "This field is required") {
  return z.string().trim().min(1, message).max(max, `Use at most ${max} characters`);
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Optional URL slug; empty means "generate from the name". */
export const optionalSlug = z
  .string()
  .trim()
  .toLowerCase()
  .max(180, "Use at most 180 characters")
  .optional()
  .transform((value) => value || null)
  .refine((value) => value === null || SLUG_PATTERN.test(value), "Use lowercase letters, numbers and single hyphens");

export const optionalId = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || null)
  .refine((value) => value === null || z.uuid().safeParse(value).success, "Invalid selection");

/**
 * Money as a decimal string with up to 2 decimals ("1299", "1299.50").
 * Kept as a string so it reaches MySQL DECIMAL without float rounding.
 */
export const moneyString = z
  .string()
  .trim()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount like 1299 or 1299.50");

export const optionalMoneyString = z
  .string()
  .trim()
  .optional()
  .transform((value) => value || null)
  .refine((value) => value === null || /^\d{1,10}(\.\d{1,2})?$/.test(value), "Enter an amount like 1299 or 1299.50");

export function intInRange(min: number, max: number) {
  return z.coerce.number({ error: "Enter a whole number" }).int("Enter a whole number").min(min, `Minimum is ${min}`).max(max, `Maximum is ${max}`);
}

export function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 180);
}
