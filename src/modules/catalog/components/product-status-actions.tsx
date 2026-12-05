"use client";

import { Archive, ArchiveRestore, Loader2 } from "lucide-react";
import { useState, useTransition } from "react";

import { archiveProductAction, restoreProductAction } from "@/modules/catalog/product.actions";

/** Archive (hide, keep history) or restore as draft. Products are never hard-deleted here. */
export function ProductStatusActions({ id, name, archived, canArchive, canRestore }: { id: string; name: string; archived: boolean; canArchive: boolean; canRestore: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (archived ? !canRestore : !canArchive) return null;

  const onClick = () => {
    if (!archived && !window.confirm(`Archive “${name}”? It will be hidden from the website. Orders and stock history are kept, and you can restore it later.`)) return;
    startTransition(async () => {
      setError(null);
      const result = archived ? await restoreProductAction(id) : await archiveProductAction(id);
      if (!result.ok) setError(result.message ?? "Something went wrong.");
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={onClick}
        disabled={pending}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-white px-4 text-sm font-semibold text-wine transition-colors hover:bg-cream disabled:opacity-60"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : archived ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />}
        {archived ? "Restore as draft" : "Archive"}
      </button>
      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
