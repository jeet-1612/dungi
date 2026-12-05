import type { ActionResult } from "@/lib/errors";

/** State returned by form server actions used with useActionState. */
export type FormState =
  | {
      status: "error" | "success";
      message?: string;
      fieldErrors?: Record<string, string[]>;
      /** Echoed back so the form keeps what was typed after an error. */
      values?: Record<string, string>;
    }
  | undefined;

/** Plain object from FormData; repeated keys (multi-selects, checkboxes) become arrays. */
export function formDataToObject(formData: FormData): Record<string, string | string[]> {
  const result: Record<string, string | string[]> = {};
  for (const [key, raw] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue; // React's internal action fields
    const value = typeof raw === "string" ? raw : raw.name;
    const existing = result[key];
    if (existing === undefined) result[key] = value;
    else result[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
  }
  return result;
}

/** Single-valued copy for echoing back into inputs. */
export function echoValues(input: Record<string, string | string[]>): Record<string, string> {
  return Object.fromEntries(Object.entries(input).map(([key, value]) => [key, Array.isArray(value) ? value.join(",") : value]));
}

export function resultToFormState(result: Extract<ActionResult<unknown>, { ok: false }>, values?: Record<string, string>): FormState {
  return { status: "error", message: result.message, fieldErrors: result.fieldErrors, values };
}
