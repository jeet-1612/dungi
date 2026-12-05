"use client";

import { Loader2, Pencil, Plus, Rows3, Trash2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import { Badge, Panel } from "@/components/admin/admin-ui";
import { CheckboxField, SelectField, TextField } from "@/components/admin/form-fields";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { discountPercent, formatINR } from "@/lib/format";
import { addVariantAction, createSizeSetAction, deleteVariantAction, updateVariantAction } from "@/modules/catalog/product.actions";

export interface VariantRow {
  id: string;
  sku: string;
  name: string | null;
  price: string;
  compareAtPrice: string | null;
  costPrice: string | null;
  weightGrams: number | null;
  isDefault: boolean;
  isActive: boolean;
  orderCount: number;
  options: Record<string, string>;
  optionLabel: string;
  stock: number;
}

export interface VariantAxis {
  id: string;
  name: string;
  values: { id: string; value: string }[];
}

const iconButton =
  "inline-grid size-8 place-items-center rounded-lg border border-border bg-white text-foreground/70 transition-colors hover:border-wine/40 hover:text-wine disabled:opacity-50";

export function VariantManager({ productId, variants, axes, canEdit }: { productId: string; variants: VariantRow[]; axes: VariantAxis[]; canEdit: boolean }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState<"variant" | "sizes" | null>(null);
  const first = variants[0];

  return (
    <Panel
      title="Sizes, variants and prices"
      description="Each variant has its own SKU, price, MRP and stock. Use options such as Size or Colour to tell them apart."
      actions={
        canEdit && (
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={() => setAdding(adding === "sizes" ? null : "sizes")} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-white px-3 text-sm font-semibold text-wine hover:bg-cream">
              <Rows3 className="size-4" /> Add sizes
            </button>
            <button type="button" onClick={() => setAdding(adding === "variant" ? null : "variant")} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-wine px-3 text-sm font-semibold text-white hover:bg-wine-light">
              <Plus className="size-4" /> Add variant
            </button>
          </div>
        )
      }
    >
      {adding === "sizes" && (
        <SizeSetForm productId={productId} axes={axes} defaultPrefix={first ? (first.optionLabel ? first.sku.replace(/-[^-]*$/, "") : first.sku) : ""} defaultPrice={first?.price ?? ""} defaultMrp={first?.compareAtPrice ?? ""} onClose={() => setAdding(null)} />
      )}
      {adding === "variant" && <VariantForm mode="add" productId={productId} axes={axes} onClose={() => setAdding(null)} />}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm [&_td]:px-3 [&_td]:py-2.5 [&_th]:px-3 [&_th]:py-2 [&_th]:text-[11px] [&_th]:font-bold [&_th]:tracking-wider [&_th]:text-muted-foreground [&_th]:uppercase">
          <thead className="border-b border-border bg-cream">
            <tr>
              <th>Variant</th>
              <th>SKU</th>
              <th className="text-right">Price</th>
              <th className="text-right">MRP</th>
              <th className="text-right">Stock</th>
              <th>Status</th>
              {canEdit && (
                <th className="text-right">
                  <span className="sr-only">Actions</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {variants.map((variant) => {
              const off = discountPercent(Number(variant.price), variant.compareAtPrice ? Number(variant.compareAtPrice) : null);
              return (
                <VariantRowView key={variant.id} variant={variant} off={off} canEdit={canEdit} editing={editing === variant.id} onEdit={() => setEditing(editing === variant.id ? null : variant.id)}>
                  {editing === variant.id && <VariantForm mode="edit" productId={productId} axes={axes} variant={variant} onClose={() => setEditing(null)} />}
                </VariantRowView>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function VariantRowView({ variant, off, canEdit, editing, onEdit, children }: {
  variant: VariantRow;
  off: number | null;
  canEdit: boolean;
  editing: boolean;
  onEdit: () => void;
  children: React.ReactNode;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const label = variant.optionLabel || variant.name || "Standard";

  const remove = () => {
    if (variant.orderCount > 0) return setError(`${variant.sku} has been ordered and cannot be deleted. Edit it and untick Active instead.`);
    if (!window.confirm(`Delete variant ${variant.sku}?`)) return;
    startTransition(async () => {
      setError(null);
      const result = await deleteVariantAction(variant.id);
      if (!result.ok) setError(result.message ?? "Could not delete.");
    });
  };

  return (
    <>
      <tr className="border-b border-border/70 last:border-0">
        <td>
          <span className="font-semibold">{label}</span>
          {variant.isDefault && <span className="ml-1.5 text-[11px] text-muted-foreground">(main)</span>}
        </td>
        <td className="font-mono text-xs">{variant.sku}</td>
        <td className="text-right tabular-nums font-semibold">{formatINR(Number(variant.price))}</td>
        <td className="text-right tabular-nums text-muted-foreground">
          {variant.compareAtPrice ? (
            <>
              <s>{formatINR(Number(variant.compareAtPrice))}</s>
              {off && <span className="ml-1 text-xs font-semibold text-discount">{off}% off</span>}
            </>
          ) : (
            "—"
          )}
        </td>
        <td className="text-right tabular-nums">{variant.stock}</td>
        <td>{variant.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}</td>
        {canEdit && (
          <td className="text-right">
            <div className="flex items-center justify-end gap-1.5">
              {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
              <button type="button" className={iconButton} onClick={onEdit} aria-label={`${editing ? "Close" : "Edit"} ${variant.sku}`} title="Edit">
                {editing ? <X className="size-3.5" /> : <Pencil className="size-3.5" />}
              </button>
              <button type="button" className={`${iconButton} hover:border-destructive/40 hover:text-destructive`} onClick={remove} disabled={pending} aria-label={`Delete ${variant.sku}`} title="Delete">
                <Trash2 className="size-3.5" />
              </button>
            </div>
          </td>
        )}
      </tr>
      {error && (
        <tr>
          <td colSpan={7} role="alert" className="text-right text-xs font-medium text-destructive">
            {error}
          </td>
        </tr>
      )}
      {children && (
        <tr>
          <td colSpan={7} className="bg-cream/60">
            {children}
          </td>
        </tr>
      )}
    </>
  );
}

function VariantForm({ mode, productId, axes, variant, onClose }: { mode: "add" | "edit"; productId: string; axes: VariantAxis[]; variant?: VariantRow; onClose: () => void }) {
  const [state, formAction] = useActionState(mode === "add" ? addVariantAction : updateVariantAction, undefined);
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const echoed = state?.status === "error" ? state.values : undefined;
  const value = (field: string, fallback: string | number | null | undefined) => echoed?.[field] ?? (fallback == null ? "" : String(fallback));
  const prefix = mode === "add" ? "new" : variant!.id.slice(0, 8);

  return (
    <form action={formAction} key={echoed ? JSON.stringify(echoed) : `fresh:${state?.message ?? ""}`} className="my-2 space-y-4 rounded-xl border border-gold/30 bg-white p-4">
      <div className="flex items-center justify-between">
        <p className="font-heading text-base font-semibold text-wine">{mode === "add" ? "New variant" : `Edit ${variant!.sku}`}</p>
        <button type="button" onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:text-wine">
          Close
        </button>
      </div>
      <FormMessage status={state?.status} message={state?.message} />
      {mode === "add" ? <input type="hidden" name="productId" value={productId} /> : <input type="hidden" name="variantId" value={variant!.id} />}
      {axes.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-3">
          {axes.map((axis) => (
            <SelectField
              key={axis.id}
              id={`${prefix}-option-${axis.id}`}
              name={`option:${axis.id}`}
              label={axis.name}
              placeholder="—"
              defaultValue={value(`option:${axis.id}`, variant?.options[axis.id])}
              options={axis.values.map((option) => ({ value: option.id, label: option.value }))}
            />
          ))}
        </div>
      )}
      {errors.options && <p className="text-xs font-medium text-destructive">{errors.options[0]}</p>}
      <div className="grid gap-3 sm:grid-cols-5">
        <TextField id={`${prefix}-sku`} name="sku" label="SKU" required defaultValue={value("sku", variant?.sku)} errors={errors.sku} className="sm:col-span-2" />
        <TextField id={`${prefix}-price`} name="price" label="Price (₹)" required inputMode="decimal" defaultValue={value("price", variant?.price)} errors={errors.price} />
        <TextField id={`${prefix}-mrp`} name="compareAtPrice" label="MRP (₹)" inputMode="decimal" defaultValue={value("compareAtPrice", variant?.compareAtPrice)} errors={errors.compareAtPrice} />
        <TextField id={`${prefix}-cost`} name="costPrice" label="Cost (₹)" inputMode="decimal" defaultValue={value("costPrice", variant?.costPrice)} errors={errors.costPrice} />
        <TextField id={`${prefix}-weight`} name="weightGrams" label="Weight (g)" inputMode="numeric" defaultValue={value("weightGrams", variant?.weightGrams)} errors={errors.weightGrams} />
        <div className="sm:col-span-2">
          <CheckboxField id={`${prefix}-active`} name="isActive" label="Active" description="Can be bought on the website" defaultChecked={echoed ? echoed.isActive === "on" : (variant?.isActive ?? true)} />
        </div>
      </div>
      <SubmitButton pendingLabel="Saving…" className="sm:w-auto sm:px-6">
        {mode === "add" ? "Add variant" : "Save variant"}
      </SubmitButton>
    </form>
  );
}

function SizeSetForm({ productId, axes, defaultPrefix, defaultPrice, defaultMrp, onClose }: {
  productId: string;
  axes: VariantAxis[];
  defaultPrefix: string;
  defaultPrice: string;
  defaultMrp: string;
  onClose: () => void;
}) {
  const [state, formAction] = useActionState(createSizeSetAction, undefined);
  const echoed = state?.status === "error" ? state.values : undefined;
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const [attributeId, setAttributeId] = useState(echoed?.attributeId ?? axes[0]?.id ?? "");
  const axis = axes.find((item) => item.id === attributeId);
  const ticked = new Set((echoed?.valueIds ?? "").split(","));

  if (axes.length === 0) {
    return (
      <div className="mb-4 rounded-xl border border-gold/30 bg-cream p-4 text-sm">
        No size options yet. Add an option type such as <strong>Size</strong> with values S, M, L… under <strong>Sizes &amp; attributes</strong>, then come back.
      </div>
    );
  }

  return (
    <form action={formAction} key={echoed ? JSON.stringify(echoed) : `fresh:${state?.message ?? ""}`} className="mb-4 space-y-4 rounded-xl border border-gold/30 bg-cream/60 p-4">
      <div className="flex items-center justify-between">
        <p className="font-heading text-base font-semibold text-wine">Add several sizes at once</p>
        <button type="button" onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:text-wine">
          Close
        </button>
      </div>
      <FormMessage status={state?.status} message={state?.message} />
      <input type="hidden" name="productId" value={productId} />
      <div className="grid gap-3 sm:grid-cols-4">
        <SelectField id="sizeset-attribute" name="attributeId" label="Option type" value={attributeId} onChange={(event) => setAttributeId(event.target.value)} options={axes.map((item) => ({ value: item.id, label: item.name }))} errors={errors.attributeId} />
        <TextField id="sizeset-prefix" name="skuPrefix" label="SKU start" required defaultValue={echoed?.skuPrefix ?? defaultPrefix} errors={errors.skuPrefix} hint="SKUs become START-S, START-M…" />
        <TextField id="sizeset-price" name="price" label="Price (₹)" required inputMode="decimal" defaultValue={echoed?.price ?? defaultPrice} errors={errors.price} />
        <TextField id="sizeset-mrp" name="compareAtPrice" label="MRP (₹)" inputMode="decimal" defaultValue={echoed?.compareAtPrice ?? defaultMrp} errors={errors.compareAtPrice} />
      </div>
      <fieldset>
        <legend className="mb-2 text-xs font-semibold text-[#5c4850]">{axis?.name ?? "Values"} to create</legend>
        {axis && axis.values.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {axis.values.map((option) => (
              <label key={option.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-white px-3 py-1.5 text-sm has-checked:border-wine has-checked:bg-blush">
                <input type="checkbox" name="valueIds" value={option.id} defaultChecked={ticked.has(option.id)} className="size-4 accent-wine" />
                {option.value}
              </label>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">This option type has no values yet.</p>
        )}
        {errors.valueIds && <p className="mt-2 text-xs font-medium text-destructive">{errors.valueIds[0]}</p>}
      </fieldset>
      <p className="text-xs text-muted-foreground">If the product still has only its first variant without a size (and no stock or orders), that variant is replaced. Sizes that already exist are skipped. Prices can be changed per size afterwards.</p>
      <SubmitButton pendingLabel="Creating…" className="sm:w-auto sm:px-6">
        Create variants
      </SubmitButton>
    </form>
  );
}
