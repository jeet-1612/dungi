"use client";

import { useActionState } from "react";

import { Panel } from "@/components/admin/admin-ui";
import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/admin/form-fields";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { createProductAction, updateProductDetailsAction } from "@/modules/catalog/product.actions";

export interface ProductFormValues {
  id?: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  categoryIds: string[];
  primaryCategoryId: string;
  hsnCode: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  isFeatured: boolean;
  metaTitle: string;
  metaDescription: string;
}

type CategoryOption = { id: string; label: string; depth: number };

/**
 * Create form (details + first price + opening stock) or, with `initial.id`,
 * the details form on the product page. Prices and stock of existing products
 * are edited per variant.
 */
export function ProductForm({ initial, categoryOptions, hasWarehouse = true }: {
  initial: ProductFormValues;
  categoryOptions: CategoryOption[];
  hasWarehouse?: boolean;
}) {
  const isEdit = Boolean(initial.id);
  const [state, formAction] = useActionState(isEdit ? updateProductDetailsAction : createProductAction, undefined);
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const echoed = state?.status === "error" ? state.values : undefined;
  const value = (field: string, fallback = "") => echoed?.[field] ?? fallback;
  const text = (field: Exclude<keyof ProductFormValues, "categoryIds" | "isFeatured" | "id">) => value(field, String(initial[field] ?? ""));
  const selected = new Set(echoed ? (echoed.categoryIds ?? "").split(",").filter(Boolean) : initial.categoryIds);
  const primary = echoed ? (echoed.primaryCategoryId ?? "") : initial.primaryCategoryId;
  const featured = echoed ? echoed.isFeatured === "on" : initial.isFeatured;
  const key = echoed ? JSON.stringify(echoed) : `initial:${state?.status ?? ""}`;
  const archived = initial.status === "ARCHIVED";

  return (
    <form action={formAction} key={key} className={isEdit ? "space-y-6" : "grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]"}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div className="space-y-6">
        <FormMessage status={state?.status} message={state?.message} />
        <Panel title="Product details">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="name" label="Product name" required maxLength={255} defaultValue={text("name")} errors={errors.name} className="sm:col-span-2" placeholder="e.g. Banarasi Silk Saree – Maroon" />
            <TextField name="slug" label="URL slug" maxLength={180} defaultValue={text("slug")} errors={errors.slug} placeholder="auto" hint="Leave empty to create it from the name" />
            <TextField name="hsnCode" label="HSN code" inputMode="numeric" maxLength={8} defaultValue={text("hsnCode")} errors={errors.hsnCode} hint="For GST invoices, e.g. 5007 for silk sarees" />
            <TextAreaField name="shortDescription" label="Short description" rows={2} maxLength={1000} defaultValue={text("shortDescription")} errors={errors.shortDescription} className="sm:col-span-2" hint="One or two lines shown near the price" />
            <TextAreaField name="description" label="Full description" rows={7} maxLength={20000} defaultValue={text("description")} errors={errors.description} className="sm:col-span-2" hint="Fabric, work, blouse piece, length, wash care. Plain text; line breaks are kept." />
          </div>
        </Panel>

        <Panel title="Categories" description="Tick every collection this product belongs to. The main category is used in the page address and breadcrumbs.">
          {categoryOptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Add a category first (Catalog › Categories).</p>
          ) : (
            <fieldset aria-describedby={errors.categoryIds ? "categoryIds-error" : undefined}>
              <legend className="sr-only">Categories</legend>
              <div className="grid gap-2 sm:grid-cols-2">
                {categoryOptions.map((option) => (
                  <div key={option.id} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2" style={{ marginLeft: option.depth * 16 }}>
                    <label className="flex min-w-0 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" name="categoryIds" value={option.id} defaultChecked={selected.has(option.id)} className="size-4 shrink-0 accent-wine" />
                      <span className="truncate">{option.label.split(" › ").at(-1)}</span>
                    </label>
                    <label className="flex shrink-0 cursor-pointer items-center gap-1 text-[11px] text-muted-foreground" title="Main category">
                      <input type="radio" name="primaryCategoryId" value={option.id} defaultChecked={primary === option.id} className="accent-gold" />
                      Main
                    </label>
                  </div>
                ))}
              </div>
              {errors.categoryIds && (
                <p id="categoryIds-error" className="mt-2 text-xs font-medium text-destructive">
                  {errors.categoryIds[0]}
                </p>
              )}
            </fieldset>
          )}
        </Panel>

        {!isEdit && (
          <Panel title="Price and stock" description="For a product in several sizes, start with one price here and add sizes on the next screen.">
            <div className="grid gap-4 sm:grid-cols-3">
              <TextField name="sku" label="SKU / product code" required maxLength={64} defaultValue={value("sku")} errors={errors.sku} placeholder="e.g. SC-SR-101" className="sm:col-span-3 sm:max-w-sm" />
              <TextField name="price" label="Selling price (₹)" required inputMode="decimal" defaultValue={value("price")} errors={errors.price} placeholder="1299" />
              <TextField name="compareAtPrice" label="MRP (₹)" inputMode="decimal" defaultValue={value("compareAtPrice")} errors={errors.compareAtPrice} placeholder="2499" hint="Shown struck through with the discount %" />
              <TextField name="costPrice" label="Cost price (₹)" inputMode="decimal" defaultValue={value("costPrice")} errors={errors.costPrice} hint="Private, for your margins" />
              <TextField name="weightGrams" label="Weight (grams)" inputMode="numeric" defaultValue={value("weightGrams")} errors={errors.weightGrams} hint="Packed weight, for shipping" />
              <TextField
                name="initialStock"
                label="Opening stock (pieces)"
                inputMode="numeric"
                defaultValue={value("initialStock")}
                errors={errors.initialStock}
                disabled={!hasWarehouse}
                hint={hasWarehouse ? "Added to the default warehouse" : "Add a warehouse first (Inventory › Warehouses)"}
              />
            </div>
          </Panel>
        )}

        <Panel title="Search engine listing" description="Optional. Used by Google and when the link is shared.">
          <div className="grid gap-4">
            <TextField name="metaTitle" label="Page title" maxLength={255} defaultValue={text("metaTitle")} errors={errors.metaTitle} />
            <TextAreaField name="metaDescription" label="Meta description" rows={3} maxLength={500} defaultValue={text("metaDescription")} errors={errors.metaDescription} />
          </div>
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Visibility">
          <div className="space-y-3">
            {archived ? (
              <>
                <input type="hidden" name="status" value="DRAFT" />
                <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">Archived: hidden from the website. Restore it to edit its status.</p>
              </>
            ) : (
              <SelectField
                name="status"
                label="Status"
                defaultValue={text("status")}
                errors={errors.status}
                options={[
                  { value: "DRAFT", label: "Draft – hidden from the website" },
                  { value: "ACTIVE", label: "Active – visible on the website" },
                ]}
              />
            )}
            <CheckboxField name="isFeatured" label="Featured" description="Shown in Featured on the homepage" defaultChecked={featured} disabled={archived} />
          </div>
        </Panel>
        <SubmitButton pendingLabel="Saving…">{isEdit ? "Save details" : "Create product"}</SubmitButton>
      </div>
    </form>
  );
}
