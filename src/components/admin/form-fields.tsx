"use client";

import { cn } from "cn";
import type { ComponentProps, ReactNode } from "react";

import { adminControlClass } from "@/components/admin/admin-ui";

/** Labelled admin form controls with accessible error text. */

function FieldShell({ id: name, label, errors, hint, children, className }: {
  id: string;
  label: string;
  errors?: string[];
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const invalid = Boolean(errors?.length);
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <label htmlFor={name} className="block text-xs font-semibold text-[#5c4850]">
        {label}
      </label>
      {children}
      {invalid ? (
        <p id={`${name}-error`} className="text-xs font-medium text-destructive">
          {errors![0]}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(name: string, errors?: string[], hint?: ReactNode) {
  return errors?.length ? `${name}-error` : hint ? `${name}-hint` : undefined;
}

export function TextField({ name, id, label, errors, hint, className, ...props }: ComponentProps<"input"> & {
  name: string;
  label: string;
  errors?: string[];
  hint?: ReactNode;
}) {
  return (
    <FieldShell id={id ?? name} label={label} errors={errors} hint={hint} className={className}>
      <input id={id ?? name} name={name} aria-invalid={errors?.length ? true : undefined} aria-describedby={describedBy(id ?? name, errors, hint)} className={adminControlClass} {...props} />
    </FieldShell>
  );
}

export function TextAreaField({ name, id, label, errors, hint, className, rows = 4, ...props }: ComponentProps<"textarea"> & {
  name: string;
  label: string;
  errors?: string[];
  hint?: ReactNode;
}) {
  return (
    <FieldShell id={id ?? name} label={label} errors={errors} hint={hint} className={className}>
      <textarea
        id={id ?? name}
        name={name}
        rows={rows}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(id ?? name, errors, hint)}
        className={cn(adminControlClass, "h-auto py-2 leading-relaxed")}
        {...props}
      />
    </FieldShell>
  );
}

export function SelectField({ name, id, label, errors, hint, className, options, placeholder, ...props }: ComponentProps<"select"> & {
  name: string;
  label: string;
  errors?: string[];
  hint?: ReactNode;
  placeholder?: string;
  options: { value: string; label: string; disabled?: boolean }[];
}) {
  return (
    <FieldShell id={id ?? name} label={label} errors={errors} hint={hint} className={className}>
      <select id={id ?? name} name={name} aria-invalid={errors?.length ? true : undefined} aria-describedby={describedBy(id ?? name, errors, hint)} className={adminControlClass} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({ name, id, label, description, ...props }: ComponentProps<"input"> & { name: string; label: string; description?: string }) {
  return (
    <label htmlFor={id ?? name} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border bg-white p-3 hover:border-wine/40">
      <input id={id ?? name} name={name} type="checkbox" className="mt-0.5 size-4 shrink-0 accent-wine" {...props} />
      <span>
        <span className="block text-sm font-semibold text-foreground">{label}</span>
        {description && <span className="block text-xs text-muted-foreground">{description}</span>}
      </span>
    </label>
  );
}
