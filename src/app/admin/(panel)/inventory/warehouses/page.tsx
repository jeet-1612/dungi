import { Pencil, Plus, Warehouse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Badge, DataTable, EmptyState, Notice, PageHeader, PrimaryLink } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { listWarehouses } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Warehouses" };

const NOTICES: Record<string, string> = { created: "Warehouse added.", updated: "Changes saved." };

export default function WarehousesPage({ searchParams }: PageProps<"/admin/inventory/warehouses">) {
  return (
    <>
      <PageHeader
        eyebrow="Inventory"
        title="Warehouses"
        description="Places where you keep stock. Most shops need just one."
        back={{ href: "/admin/inventory", label: "Stock" }}
        actions={
          <PrimaryLink href="/admin/inventory/warehouses/new">
            <Plus className="size-4" /> Add warehouse
          </PrimaryLink>
        }
      />
      <Suspense fallback={<div className="h-64 animate-pulse rounded-xl bg-muted" />}>
        <Warehouses searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Warehouses({ searchParams }: { searchParams: PageProps<"/admin/inventory/warehouses">["searchParams"] }) {
  await requirePermission("warehouses.manage");
  const [warehouses, raw] = await Promise.all([listWarehouses(), searchParams]);
  const saved = typeof raw.saved === "string" ? NOTICES[raw.saved] : undefined;

  return (
    <>
      {saved && <Notice>{saved}</Notice>}
      {warehouses.length === 0 ? (
        <EmptyState icon={<Warehouse className="size-5" />} title="No warehouse yet">
          Add your shop or store room so you can record stock. The first one becomes the default.
        </EmptyState>
      ) : (
        <DataTable>
          <thead>
            <tr>
              <th>Warehouse</th>
              <th>Location</th>
              <th className="text-right">Stock lines</th>
              <th>Status</th>
              <th className="text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {warehouses.map((warehouse) => (
              <tr key={warehouse.id}>
                <td>
                  <p className="font-semibold">{warehouse.name}</p>
                  <p className="font-mono text-xs text-muted-foreground">{warehouse.code}</p>
                </td>
                <td className="text-muted-foreground">
                  {warehouse.city}, {warehouse.stateName} {warehouse.postalCode}
                </td>
                <td className="text-right tabular-nums">{warehouse.stockLines}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {warehouse.isActive ? <Badge tone="green">Active</Badge> : <Badge>Inactive</Badge>}
                    {warehouse.isDefault && <Badge tone="gold">Default</Badge>}
                  </div>
                </td>
                <td className="text-right">
                  <Link href={`/admin/inventory/warehouses/${warehouse.id}`} className="inline-grid size-8 place-items-center rounded-lg border border-border bg-white text-foreground/70 hover:border-wine/40 hover:text-wine" aria-label={`Edit ${warehouse.name}`}>
                    <Pencil className="size-3.5" />
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </>
  );
}
