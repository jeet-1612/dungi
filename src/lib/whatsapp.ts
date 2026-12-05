import { SITE } from "@/config/site";

/** Click-to-chat link with a pre-filled message (support only; checkout stays on-site). */
export function whatsappUrl(message: string = `Hi ${SITE.name}, I have a question.`): string {
  return `https://wa.me/${SITE.whatsappNumber}?text=${encodeURIComponent(message)}`;
}

export function productEnquiryMessage(product: { name: string; sku?: string | null; url: string }): string {
  const code = product.sku ? ` (Code: ${product.sku})` : "";
  return `Hi ${SITE.name}, I'd like to know more about ${product.name}${code}.\n${product.url}`;
}
