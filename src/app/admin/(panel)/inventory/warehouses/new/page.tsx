import type { Metadata } from "next";
import { Suspense } from "react";

import { PageHeader } from "@/components/admin/admin-ui";
import { requirePermission } from "@/lib/rbac/authorize";
import { WarehouseForm } from "@/modules/inventory/components/warehouse-form";
import { getStateOptions } from "@/modules/inventory/warehouse.service";

export const metadata: Metadata = { title: "Add warehouse" };

export default function NewWarehousePage() {
  return (
    <>
      <PageHeader eyebrow="Inventory" title="Add warehouse" back={{ href: "/admin/inventory/warehouses", label: "Warehouses" }} />
      <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-muted" />}>
        <NewWarehouse />
      </Suspense>
    </>
  );
}

async function NewWarehouse() {
  await requirePermission("warehouses.manage");
  const states = await getStateOptions();
  return (
    <WarehouseForm
      states={states}
      initial={{ code: "", name: "", contactName: "", phone: "", email: "", line1: "", line2: "", city: "", stateId: "", postalCode: "", gstin: "", priority: 0, isDefault: false, isActive: true }}
    />
  );
}
