import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { PageHeader } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { WarehouseForm } from "@/modules/inventory/components/warehouse-form";
import { getStateOptions, getWarehouse } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Edit warehouse" };

export default function EditWarehousePage({ params }: PageProps<"/admin/inventory/warehouses/[id]">) {
  return (
    <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
      <EditWarehouse params={params} />
    </Suspense>
  );
}

async function EditWarehouse({ params }: { params: PageProps<"/admin/inventory/warehouses/[id]">["params"] }) {
  await requirePermission("warehouses.manage");
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const [warehouse, states] = await Promise.all([getWarehouse(id), getStateOptions()]);
  if (!warehouse) notFound();

  return (
    <>
      <PageHeader eyebrow="Inventory" title={warehouse.name} description={warehouse.code} back={{ href: "/admin/inventory/warehouses", label: "Warehouses" }} />
      <WarehouseForm
        states={states}
        initial={{
          id: warehouse.id,
          code: warehouse.code,
          name: warehouse.name,
          contactName: warehouse.contactName ?? "",
          phone: warehouse.phone ?? "",
          email: warehouse.email ?? "",
          line1: warehouse.line1,
          line2: warehouse.line2 ?? "",
          city: warehouse.city,
          stateId: String(warehouse.stateId),
          postalCode: warehouse.postalCode,
          gstin: warehouse.gstin ?? "",
          priority: warehouse.priority,
          isDefault: warehouse.isDefault,
          isActive: warehouse.isActive,
        }}
      />
    </>
  );
}
