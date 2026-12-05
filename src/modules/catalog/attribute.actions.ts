"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";

import { actorFrom } from "@/lib/actor";
import type { ActionResult } from "@/lib/errors";
import { echoValues, formDataToObject, resultToFormState, type FormState } from "@/lib/form-state";
import { staffAction } from "@/lib/rbac/authorize";
import { CATALOG_TAGS } from "@/modules/catalog/catalog.queries";
import { attributeInputSchema, attributeValueInputSchema } from "@/modules/catalog/attribute.schemas";
import { addAttributeValue, createAttribute, deleteAttribute, deleteAttributeValue, updateAttribute } from "@/modules/catalog/attribute.service";

const PERMISSIONS = ["attributes.manage"] as const;

function changed() {
  updateTag(CATALOG_TAGS.products); // option names appear on product pages
  refresh();
}

const save = staffAction(
  { permissions: PERMISSIONS, schema: attributeInputSchema.extend({ id: z.uuid().optional() }) },
  async ({ id, ...input }, context) => {
    if (id) await updateAttribute(actorFrom(context), id, input);
    else await createAttribute(actorFrom(context), input);
    changed();
  },
);

export async function saveAttributeAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await save(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: input.id ? "Option type saved." : "Option type added." };
}

const addValue = staffAction(
  { permissions: PERMISSIONS, schema: attributeValueInputSchema.extend({ attributeId: z.uuid() }) },
  async ({ attributeId, ...input }, context) => {
    await addAttributeValue(actorFrom(context), attributeId, input);
    changed();
  },
);

export async function addAttributeValueAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await addValue(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  return { status: "success", message: `“${String(input.value).trim()}” added.` };
}

const remove = staffAction({ permissions: PERMISSIONS, schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await deleteAttribute(actorFrom(context), id);
  changed();
});

export async function deleteAttributeAction(id: string): Promise<ActionResult<void>> {
  return remove({ id });
}

const removeValue = staffAction({ permissions: PERMISSIONS, schema: z.object({ id: z.uuid() }) }, async ({ id }, context) => {
  await deleteAttributeValue(actorFrom(context), id);
  changed();
});

export async function deleteAttributeValueAction(id: string): Promise<ActionResult<void>> {
  return removeValue({ id });
}
