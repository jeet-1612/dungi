import { Ruler } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { EmptyState, PageHeader, Panel } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { listAttributes } from "@/modules/catalog/attribute.service";
import { AttributeCard, AttributeForm } from "@/modules/catalog/components/attribute-manager";

export const metadata: Metadata = { title: "Sizes & attributes" };

export default function AttributesPage() {
  return (
    <>
      <PageHeader eyebrow="Catalog" title="Sizes & attributes" description="Option types such as Size or Colour, and their values. Products use them to create variants." />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <Attributes />
      </Suspense>
    </>
  );
}

async function Attributes() {
  await requirePermission("attributes.manage");
  const attributes = await listAttributes();
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="min-w-0 space-y-6">
        {attributes.length === 0 ? (
          <EmptyState icon={<Ruler className="size-5" />} title="No option types yet">
            Start with <strong>Size</strong> (for example XS, S, M, L, XL, XXL, Free Size) so kurtis, suits and leggings can be sold in sizes.
          </EmptyState>
        ) : (
          attributes.map((attribute) => <AttributeCard key={attribute.id} attribute={attribute} />)
        )}
      </div>
      <div>
        <Panel title="Add option type">
          <AttributeForm />
        </Panel>
      </div>
    </div>
  );
}
