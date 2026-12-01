import { db } from "@/lib/db";
import type { DocField } from "@/components/client/doc-form";

export async function poHeader(): Promise<DocField[]> {
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return [
    { name: "supplierId", label: "Supplier", type: "combobox", loadUrl: "/api/lookup/suppliers", required: true, placeholder: "Search suppliers" },
    { name: "orderDate", label: "Order date", type: "date" },
    { name: "expectedDate", label: "Expected delivery", type: "date", hint: "Shown as late on the dashboard after this date" },
    { name: "warehouseId", label: "Deliver to", type: "select", options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
    { name: "supplierRef", label: "Supplier reference", placeholder: "Their quotation / order no." },
    { name: "remarks", label: "Remarks", type: "textarea", span: 3 },
  ];
}
