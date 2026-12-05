"use client";

import { useActionState } from "react";

import { CheckboxField, SelectField, TextAreaField, TextField } from "@/components/admin/form-fields";
import { Panel } from "@/components/admin/admin-ui";
import { FormMessage, SubmitButton } from "@/components/forms/form-controls";
import { saveCategoryAction } from "@/modules/catalog/category.actions";

export interface CategoryFormValues {
  id?: string;
  name: string;
  slug: string;
  parentId: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
  isFeatured: boolean;
  metaTitle: string;
  metaDescription: string;
}

export function CategoryForm({ initial, parentOptions }: {
  initial: CategoryFormValues;
  parentOptions: { id: string; label: string; depth: number }[];
}) {
  const [state, formAction] = useActionState(saveCategoryAction, undefined);
  const errors = state?.fieldErrors ?? {};
  // After a failed submit, show what was typed rather than the original values.
  const value = (field: keyof CategoryFormValues) => state?.values?.[field] ?? String(initial[field] ?? "");
  const checked = (field: "isActive" | "isFeatured") => (state?.values ? state.values[field] === "on" : initial[field]);
  const key = state?.values ? JSON.stringify(state.values) : "initial"; // remount inputs with echoed values

  return (
    <form action={formAction} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]" key={key}>
      {initial.id && <input type="hidden" name="id" value={initial.id} />}

      <div className="space-y-6">
        <FormMessage status={state?.status} message={state?.message} />
        <Panel title="Category details">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField name="name" label="Name" required maxLength={150} defaultValue={value("name")} errors={errors.name} className="sm:col-span-2" />
            <TextField
              name="slug"
              label="URL slug"
              maxLength={180}
              defaultValue={value("slug")}
              errors={errors.slug}
              hint="Leave empty to create it from the name, e.g. silk-sarees"
              placeholder="auto"
            />
            <SelectField
              name="parentId"
              label="Parent category"
              defaultValue={value("parentId")}
              errors={errors.parentId}
              placeholder="None (top level)"
              options={parentOptions.filter((option) => option.id !== initial.id).map((option) => ({ value: option.id, label: option.label }))}
            />
            <TextAreaField name="description" label="Description" rows={5} maxLength={5000} defaultValue={value("description")} errors={errors.description} className="sm:col-span-2" />
          </div>
        </Panel>

        <Panel title="Search engine listing" description="Optional. Used by Google and when the link is shared.">
          <div className="grid gap-4">
            <TextField name="metaTitle" label="Page title" maxLength={255} defaultValue={value("metaTitle")} errors={errors.metaTitle} />
            <TextAreaField name="metaDescription" label="Meta description" rows={3} maxLength={500} defaultValue={value("metaDescription")} errors={errors.metaDescription} />
          </div>
        </Panel>
      </div>

      <div className="space-y-6">
        <Panel title="Visibility">
          <div className="space-y-3">
            <CheckboxField name="isActive" label="Active" description="Shown on the website" defaultChecked={checked("isActive")} />
            <CheckboxField name="isFeatured" label="Featured" description="Shown in Top Collections on the homepage" defaultChecked={checked("isFeatured")} />
            <TextField name="sortOrder" label="Sort order" type="number" min={0} max={100000} defaultValue={value("sortOrder")} errors={errors.sortOrder} hint="Lower numbers appear first" />
          </div>
        </Panel>
        <Panel title="Image">
          <p className="text-sm text-muted-foreground">Category images can be uploaded once Cloudinary is connected. Until then the website shows the category initial.</p>
        </Panel>
        <SubmitButton pendingLabel="Saving…">{initial.id ? "Save changes" : "Create category"}</SubmitButton>
      </div>
    </form>
  );
}
