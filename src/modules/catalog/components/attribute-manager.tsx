"use client";

import { Loader2, Pencil, Trash2, X } from "lucide-react";
import { useActionState, useState, useTransition } from "react";

import { Badge, Panel } from "@/components/admin/admin-ui";
import { CheckboxField, SelectField, TextField } from "@/components/admin/form-fields";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { addAttributeValueAction, deleteAttributeAction, deleteAttributeValueAction, saveAttributeAction } from "@/modules/catalog/attribute.actions";

export interface AttributeItem {
  id: string;
  name: string;
  type: "SELECT" | "COLOR" | "TEXT";
  isVariantAxis: boolean;
  isFilterable: boolean;
  sortOrder: number;
  usage: number;
  values: { id: string; value: string; colorHex: string | null; usage: number }[];
}

type Result = { ok: boolean; message?: string };

function useRunner() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (task: () => Promise<Result>) =>
    startTransition(async () => {
      setError(null);
      const result = await task();
      if (!result.ok) setError(result.message ?? "Something went wrong.");
    });
  return { pending, error, setError, run };
}

export function AttributeForm({ attribute, onClose }: { attribute?: AttributeItem; onClose?: () => void }) {
  const [state, formAction] = useActionState(saveAttributeAction, undefined);
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const echoed = state?.status === "error" ? state.values : undefined;
  const prefix = attribute ? `attr-${attribute.id.slice(0, 8)}` : "attr-new";
  const checked = (field: "isVariantAxis" | "isFilterable", fallback: boolean) => (echoed ? echoed[field] === "on" : fallback);

  return (
    <form action={formAction} key={echoed ? JSON.stringify(echoed) : `fresh:${state?.message ?? ""}`} className="space-y-3">
      <FormMessage status={state?.status} message={state?.message} />
      {attribute && <input type="hidden" name="id" value={attribute.id} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <TextField id={`${prefix}-name`} name="name" label="Name" required maxLength={100} defaultValue={echoed?.name ?? attribute?.name} errors={errors.name} placeholder="e.g. Size" />
        <SelectField
          id={`${prefix}-type`}
          name="type"
          label="Type"
          defaultValue={echoed?.type ?? attribute?.type ?? "SELECT"}
          options={[
            { value: "SELECT", label: "List (S, M, L…)" },
            { value: "COLOR", label: "Colour (with swatch)" },
            { value: "TEXT", label: "Text" },
          ]}
        />
        <TextField id={`${prefix}-sort`} name="sortOrder" label="Sort order" type="number" min={0} max={100000} defaultValue={echoed?.sortOrder ?? attribute?.sortOrder ?? 0} errors={errors.sortOrder} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <CheckboxField id={`${prefix}-axis`} name="isVariantAxis" label="Used for variants" description="Customers choose it before adding to bag (e.g. Size)" defaultChecked={checked("isVariantAxis", attribute?.isVariantAxis ?? true)} />
        <CheckboxField id={`${prefix}-filter`} name="isFilterable" label="Shop filter" description="Shown as a filter on category pages" defaultChecked={checked("isFilterable", attribute?.isFilterable ?? true)} />
      </div>
      <div className="flex items-center gap-3">
        <SubmitButton pendingLabel="Saving…" className="sm:w-auto sm:px-6">
          {attribute ? "Save" : "Add option type"}
        </SubmitButton>
        {onClose && (
          <button type="button" onClick={onClose} className="text-sm font-semibold text-muted-foreground hover:text-wine">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function AddValueForm({ attribute }: { attribute: AttributeItem }) {
  const [state, formAction] = useActionState(addAttributeValueAction, undefined);
  const errors = state?.status === "error" ? (state.fieldErrors ?? {}) : {};
  const echoed = state?.status === "error" ? state.values : undefined;
  const prefix = `val-${attribute.id.slice(0, 8)}`;
  return (
    <form action={formAction} key={echoed ? JSON.stringify(echoed) : `fresh:${state?.message ?? ""}`} className="mt-4 space-y-2">
      <input type="hidden" name="attributeId" value={attribute.id} />
      <div className="flex flex-wrap items-end gap-2">
        <TextField id={`${prefix}-value`} name="value" label={`New ${attribute.name.toLowerCase()} value`} required maxLength={150} defaultValue={echoed?.value} errors={errors.value} placeholder={attribute.type === "COLOR" ? "e.g. Maroon" : "e.g. XL"} className="w-48" />
        {attribute.type === "COLOR" && (
          <TextField id={`${prefix}-hex`} name="colorHex" label="Colour code" maxLength={7} defaultValue={echoed?.colorHex} errors={errors.colorHex} placeholder="#650D32" className="w-32" />
        )}
        <SubmitButton pendingLabel="Adding…" className="w-auto px-4">
          Add
        </SubmitButton>
      </div>
      {state?.status === "success" && <p className="text-xs font-medium text-discount">{state.message}</p>}
      {state?.status === "error" && !errors.value && <p className="text-xs font-medium text-destructive">{state.message}</p>}
    </form>
  );
}

export function AttributeCard({ attribute }: { attribute: AttributeItem }) {
  const [editing, setEditing] = useState(false);
  const { pending, error, setError, run } = useRunner();

  return (
    <Panel
      title={attribute.name}
      description={
        <span className="flex flex-wrap gap-1">
          {attribute.isVariantAxis && <Badge tone="wine">Variants</Badge>}
          {attribute.isFilterable && <Badge tone="gold">Shop filter</Badge>}
          <Badge>{attribute.usage ? `Used ${attribute.usage}×` : "Not used yet"}</Badge>
        </span>
      }
      actions={
        <div className="flex items-center gap-1.5">
          {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
          <button type="button" onClick={() => setEditing(!editing)} className="inline-grid size-8 place-items-center rounded-lg border border-border text-foreground/70 hover:border-wine/40 hover:text-wine" aria-label={editing ? "Close" : `Edit ${attribute.name}`}>
            {editing ? <X className="size-3.5" /> : <Pencil className="size-3.5" />}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              if (attribute.usage > 0) return setError(`${attribute.name} is used by products and cannot be deleted.`);
              if (window.confirm(`Delete “${attribute.name}” and all its values?`)) run(() => deleteAttributeAction(attribute.id));
            }}
            className="inline-grid size-8 place-items-center rounded-lg border border-border text-foreground/70 hover:border-destructive/40 hover:text-destructive"
            aria-label={`Delete ${attribute.name}`}
          >
            <Trash2 className="size-3.5" />
          </button>
        </div>
      }
    >
      {error && (
        <p role="alert" className="mb-3 text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      {editing && (
        <div className="mb-4 rounded-xl border border-gold/30 bg-cream/60 p-4">
          <AttributeForm attribute={attribute} onClose={() => setEditing(false)} />
        </div>
      )}
      {attribute.values.length === 0 ? (
        <p className="text-sm text-muted-foreground">No values yet.</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {attribute.values.map((value) => (
            <li key={value.id} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white py-1 pr-1 pl-3 text-sm">
              {value.colorHex && <span className="size-3.5 rounded-full ring-1 ring-border" style={{ backgroundColor: value.colorHex }} aria-hidden />}
              {value.value}
              {value.usage > 0 && <span className="text-[11px] text-muted-foreground">({value.usage})</span>}
              <button
                type="button"
                disabled={pending}
                onClick={() => {
                  if (value.usage > 0) return setError(`“${value.value}” is used by ${value.usage} variant${value.usage === 1 ? "" : "s"} and cannot be removed.`);
                  run(() => deleteAttributeValueAction(value.id));
                }}
                className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Remove ${value.value}`}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddValueForm attribute={attribute} />
    </Panel>
  );
}
