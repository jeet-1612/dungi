"use client";

import { useActionState } from "react";

import { Panel } from "@/components/admin/admin-ui";
import { CheckboxField, SelectField, TextField } from "@/components/admin/form-fields";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { saveWarehouseAction } from "@/modules/inventory/warehouse.actions";

export interface WarehouseFormValues {
  id?: string;
  code: string;
  name: string;
  contactName: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  stateId: string;
  postalCode: string;
  gstin: string;
  priority: number;
  isDefault: boolean;
  isActive: boolean;
}

export function WarehouseForm({ initial, states }: { initial: WarehouseFormValues; states: { id: number; name: string }[] }) {
  const [state, formAction] = useActionState(saveWarehouseAction, undefined);
  const errors = state?.fieldErrors ?? {};
  const value = (field: Exclude<keyof WarehouseFormValues, "isDefault" | "isActive">) => state?.values?.[field] ?? String(initial[field] ?? "");
  const checked = (field: "isDefault" | "isActive") => (state?.values ? state.values[field] === "on" : initial[field]);

  return (
    <form action={formAction} key={state?.values ? JSON.stringify(state.values) : "initial"} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      {initial.id && <input type="hidden" name="id" value={initial.id} />}
      <div className="space-y-6">
        <FormMessage status={state?.status} message={state?.message} />
        <Panel title="Warehouse">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="name" label="Name" required maxLength={150} defaultValue={value("name")} errors={errors.name} placeholder="e.g. Main store" />
            <TextField name="code" label="Short code" required maxLength={30} defaultValue={value("code")} errors={errors.code} placeholder="MAIN" hint="Used on pick lists" />
            <TextField name="contactName" label="Contact person" maxLength={150} defaultValue={value("contactName")} errors={errors.contactName} />
            <TextField name="phone" label="Phone" type="tel" maxLength={20} defaultValue={value("phone")} errors={errors.phone} />
            <TextField name="email" label="Email" type="email" maxLength={255} defaultValue={value("email")} errors={errors.email} className="sm:col-span-2" />
          </div>
        </Panel>
        <Panel title="Address" description="Used as the pickup address for couriers and on GST invoices.">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="line1" label="Address line 1" required maxLength={255} defaultValue={value("line1")} errors={errors.line1} className="sm:col-span-2" />
            <TextField name="line2" label="Address line 2" maxLength={255} defaultValue={value("line2")} errors={errors.line2} className="sm:col-span-2" />
            <TextField name="city" label="City" required maxLength={100} defaultValue={value("city")} errors={errors.city} />
            <SelectField name="stateId" label="State" required defaultValue={value("stateId")} errors={errors.stateId} placeholder="Choose a state" options={states.map((item) => ({ value: String(item.id), label: item.name }))} />
            <TextField name="postalCode" label="PIN code" required inputMode="numeric" maxLength={6} defaultValue={value("postalCode")} errors={errors.postalCode} />
            <TextField name="gstin" label="GSTIN" maxLength={15} defaultValue={value("gstin")} errors={errors.gstin} hint="Optional. Must match the state." />
          </div>
        </Panel>
      </div>
      <div className="space-y-6">
        <Panel title="Settings">
          <div className="space-y-3">
            <CheckboxField name="isActive" label="Active" description="Stock here counts as available" defaultChecked={checked("isActive")} />
            <CheckboxField name="isDefault" label="Default warehouse" description="Opening stock and new orders use it" defaultChecked={checked("isDefault")} />
            {errors.isDefault && <p className="text-xs font-medium text-destructive">{errors.isDefault[0]}</p>}
            {errors.isActive && <p className="text-xs font-medium text-destructive">{errors.isActive[0]}</p>}
            <TextField name="priority" label="Priority" type="number" min={0} max={1000} defaultValue={value("priority")} errors={errors.priority} hint="Lower ships first when stock is in several places" />
          </div>
        </Panel>
        <SubmitButton pendingLabel="Saving…">{initial.id ? "Save changes" : "Add warehouse"}</SubmitButton>
      </div>
    </form>
  );
}
