/**
 * Minimal, safe template rendering for email_templates rows.
 * Placeholders look like {{ name }}. In HTML bodies every value is
 * HTML-escaped; unknown placeholders render as an empty string.
 */
const PLACEHOLDER = /\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g;

export type TemplateVariables = Record<string, string | number | null | undefined>;

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderTemplate(template: string, variables: TemplateVariables, mode: "html" | "text"): string {
  return template.replace(PLACEHOLDER, (_match, key: string) => {
    const value = variables[key];
    if (value === null || value === undefined) return "";
    const text = String(value);
    return mode === "html" ? escapeHtml(text) : text;
  });
}
