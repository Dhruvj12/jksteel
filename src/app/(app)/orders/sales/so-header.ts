import { db } from "@/lib/db";
import type { DocField } from "@/components/client/doc-form";

export async function soHeader(): Promise<DocField[]> {
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return [
    { name: "customerId", label: "Customer", type: "combobox", loadUrl: "/api/lookup/customers", required: true, placeholder: "Search customers", fill: { customerGstin: "gstin", deliveryAddress: "address" } },
    { name: "customerPoNo", label: "Customer PO no.", placeholder: "Their order reference" },
    { name: "orderDate", label: "Order date", type: "date" },
    { name: "warehouseId", label: "Supply from", type: "select", options: warehouses.map((w) => ({ value: w.id, label: w.name })), hint: "Reservations must come from this warehouse" },
    { name: "expectedDispatch", label: "Promised dispatch", type: "date" },
    { name: "customerGstin", label: "Customer GSTIN", hint: "Filled from the customer; checked against the E-Way Bill" },
    { name: "deliveryAddress", label: "Delivery address", type: "textarea", span: 2 },
    { name: "deliveryNotes", label: "Delivery notes", type: "textarea" },
  ];
}
