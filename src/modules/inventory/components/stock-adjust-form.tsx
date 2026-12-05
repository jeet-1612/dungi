"use client";

import { useActionState } from "react";

import { SelectField, TextField } from "@/components/admin/form-fields";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { adjustStockAction } from "@/modules/catalog/product.actions";

/**
 * Stock change for one variant in one warehouse: set a counted number,
 * add a delivery, or remove damaged/lost pieces. Every change is logged.
 */
export function StockAdjustForm({ variants, warehouses, idPrefix = "stock", compact = false }: {
  variants: { id: string; label: string }[];
  warehouses: { id: string; name: string; isDefault: boolean }[];
  idPrefix?: string;
  compact?: boolean;
}) {
  const [state, formAction] = useActionState(adjustStockAction, undefined);
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const echoed = state?.status === "error" ? state.values : undefined;
  const defaultWarehouse = warehouses.find((warehouse) => warehouse.isDefault)?.id ?? warehouses[0]?.id ?? "";

  if (warehouses.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a warehouse (Inventory › Warehouses) before entering stock.</p>;
  }

  return (
    <form action={formAction} key={echoed ? JSON.stringify(echoed) : `fresh:${state?.message ?? ""}`} className="space-y-3">
      <FormMessage status={state?.status} message={state?.message} />
      <div className={compact ? "grid gap-3 sm:grid-cols-2" : "grid gap-3 sm:grid-cols-2 lg:grid-cols-5"}>
        {variants.length === 1 ? (
          <input type="hidden" name="variantId" value={variants[0]!.id} />
        ) : (
          <SelectField id={`${idPrefix}-variant`} name="variantId" label="Variant" defaultValue={echoed?.variantId} options={variants.map((variant) => ({ value: variant.id, label: variant.label }))} errors={errors.variantId} />
        )}
        <SelectField
          id={`${idPrefix}-warehouse`}
          name="warehouseId"
          label="Warehouse"
          defaultValue={echoed?.warehouseId ?? defaultWarehouse}
          options={warehouses.map((warehouse) => ({ value: warehouse.id, label: warehouse.name }))}
          errors={errors.warehouseId}
        />
        <SelectField
          id={`${idPrefix}-mode`}
          name="mode"
          label="Change"
          defaultValue={echoed?.mode ?? "add"}
          options={[
            { value: "add", label: "Add (new delivery)" },
            { value: "remove", label: "Remove (damaged, lost)" },
            { value: "set", label: "Set to counted number" },
          ]}
        />
        <TextField id={`${idPrefix}-quantity`} name="quantity" label="Pieces" required inputMode="numeric" defaultValue={echoed?.quantity} errors={errors.quantity} />
        <TextField id={`${idPrefix}-note`} name="note" label="Note" maxLength={500} defaultValue={echoed?.note} placeholder="Optional" />
      </div>
      <SubmitButton pendingLabel="Saving…" className="sm:w-auto sm:px-6">
        Update stock
      </SubmitButton>
    </form>
  );
}
