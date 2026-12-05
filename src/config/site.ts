/**
 * Store identity and fixed brand copy. These are business facts, not catalogue
 * data: products, categories and banners always come from the database.
 * (Moves to admin-editable site settings in the settings module.)
 */
export const SITE = {
  name: "SHREE COLLECTION",
  owner: "DUNGI.IN",
  tagline: "Style for every beautiful you",
  description: "Premium sarees, kurtis, suits, dresses and accessories at honest, direct-store prices.",
  /** International format without "+", as used by wa.me links. */
  whatsappNumber: "917735500660",
  whatsappDisplay: "+91 77355 00660",
  announcements: ["Cash on Delivery available", "Secure online payments", "Fast dispatch across India"],
} as const;
