"use client";

import { Eye, EyeOff, Loader2, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import { deleteCategoryAction, setCategoryActiveAction } from "@/modules/catalog/category.actions";

export function CategoryRowActions({ id, name, isActive, inUse }: { id: string; name: string; isActive: boolean; inUse: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = (task: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      setError(null);
      const result = await task();
      if (!result.ok) setError(result.message ?? "Something went wrong.");
    });

  const button = "inline-grid size-8 place-items-center rounded-lg border border-border bg-white text-foreground/70 transition-colors hover:border-wine/40 hover:text-wine disabled:opacity-50";

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-1.5">
        {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
        <Link href={`/admin/catalog/categories/${id}`} className={button} aria-label={`Edit ${name}`} title="Edit">
          <Pencil className="size-3.5" />
        </Link>
        <button
          type="button"
          className={button}
          disabled={pending}
          onClick={() => run(() => setCategoryActiveAction(id, !isActive))}
          aria-label={isActive ? `Deactivate ${name}` : `Activate ${name}`}
          title={isActive ? "Deactivate (hide from website)" : "Activate"}
        >
          {isActive ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
        </button>
        <button
          type="button"
          className={`${button} hover:border-destructive/40 hover:text-destructive`}
          disabled={pending}
          onClick={() => {
            const warning = inUse
              ? `“${name}” is in use and cannot be deleted. Deactivate it instead.`
              : `Delete “${name}” permanently? This cannot be undone.`;
            if (inUse) return setError(warning);
            if (window.confirm(warning)) run(() => deleteCategoryAction(id));
          }}
          aria-label={`Delete ${name}`}
          title="Delete"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      {error && (
        <p role="alert" className="max-w-64 text-right text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
