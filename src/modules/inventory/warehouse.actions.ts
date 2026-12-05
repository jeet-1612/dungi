"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { actorFrom } from "@/lib/actor";
import { echoValues, formDataToObject, resultToFormState, type FormState } from "@/lib/form-state";
import { staffAction } from "@/lib/rbac/authorize";
import { CATALOG_TAGS } from "@/modules/catalog/catalog.queries";
import { warehouseInputSchema } from "@/modules/inventory/warehouse.schemas";
import { createWarehouse, updateWarehouse } from "@/modules/inventory/warehouse.service";

const save = staffAction(
  { permissions: ["warehouses.manage"], schema: warehouseInputSchema.extend({ id: z.uuid().optional() }) },
  async ({ id, ...input }, context) => {
    if (id) await updateWarehouse(actorFrom(context), id, input);
    else await createWarehouse(actorFrom(context), input);
    updateTag(CATALOG_TAGS.products); // deactivating a warehouse can change in-stock status
  },
);

/** Create or edit form. Redirects to the warehouse list on success. */
export async function saveWarehouseAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const input = formDataToObject(formData);
  const result = await save(input);
  if (!result.ok) return resultToFormState(result, echoValues(input));
  redirect(`/admin/inventory/warehouses?saved=${input.id ? "updated" : "created"}`);
}
