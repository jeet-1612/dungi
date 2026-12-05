import { ShieldX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Access denied", robots: { index: false, follow: false } };

/** Shown when a signed-in staff member lacks the permission a page requires. */
export default function AdminForbiddenPage() {
  return (
    <div className="mx-auto max-w-md rounded-xl border border-border bg-card p-8 text-center">
      <ShieldX className="mx-auto size-10 text-wine" aria-hidden />
      <h1 className="mt-3 font-heading text-2xl font-semibold text-wine">Access denied</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Your role does not include permission for this page. If you need access, ask a Super Admin.
      </p>
      <Button asChild className="mt-6">
        <Link href="/admin">Back to Store Studio</Link>
      </Button>
    </div>
  );
}
