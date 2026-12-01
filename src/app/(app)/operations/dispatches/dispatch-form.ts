import { db } from "@/lib/db";
import type { DocField, LinesDef } from "@/components/client/doc-form";

export async function dispatchHeader(): Promise<DocField[]> {
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return [
    { name: "salesOrderId", label: "Sales order", type: "combobox", loadUrl: "/api/lookup/sales-orders?open=1", placeholder: "Search confirmed orders", hint: "Optional, but links the dispatch to the order and its reservations",
      fill: { customerId: "customerId", customerId__label: "customerName", warehouseId: "warehouseId", deliveryAddress: "deliveryAddress" }, linesUrl: "/api/so-reservations/{value}" },
    { name: "customerId", label: "Customer", type: "combobox", loadUrl: "/api/lookup/customers", required: true, placeholder: "Search customers" },
    { name: "warehouseId", label: "Dispatch from", type: "select", options: warehouses.map((w) => ({ value: w.id, label: w.name })), required: true },
    { name: "dispatchDate", label: "Dispatch date", type: "date" },
    { name: "vehicleNo", label: "Vehicle no.", placeholder: "MH 04 AB 1234" },
    { name: "transporter", label: "Transporter" },
    { name: "lrNo", label: "LR no." },
    { name: "challanNo", label: "Delivery challan no." },
    { name: "invoiceNo", label: "Invoice no.", hint: "Used to match the E-Way Bill" },
    { name: "invoiceDate", label: "Invoice date", type: "date" },
    { name: "deliveryAddress", label: "Delivery address", type: "textarea", span: 2 },
  ];
}

export const DISPATCH_LINES: LinesDef = {
  name: "items",
  title: "Coils going out",
  description: "Only sellable coils in the chosen warehouse are listed. Enter the weighbridge weight as Actual kg when you have it.",
  addLabel: "Add coil",
  columns: [
    { key: "coilId", label: "Coil", type: "combobox", loadUrl: "/api/lookup/coils?sellable=1&warehouseId={warehouseId}", required: true, width: "320px", fill: { plannedWeightKg: "currentWeightKg" } },
    { key: "salesOrderItemId", label: "Order line", optionsUrl: "/api/so-items/{salesOrderId}", width: "260px" },
    { key: "plannedWeightKg", label: "Planned kg", type: "number", required: true, sum: true, unit: "kg", width: "125px" },
    { key: "actualWeightKg", label: "Actual kg", type: "number", sum: true, unit: "kg", width: "125px" },
  ],
};
