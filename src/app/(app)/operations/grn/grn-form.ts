import { db } from "@/lib/db";
import type { DocField, LinesDef } from "@/components/client/doc-form";

export const INWARD_TYPES = [
  { value: "PURCHASE_RECEIPT", label: "Purchase receipt (from a supplier)" },
  { value: "DIRECT_INWARD", label: "Direct inward (no PO)" },
  { value: "OPENING_STOCK", label: "Opening stock" },
  { value: "JOB_WORK_RECEIPT", label: "Job-work receipt" },
  { value: "PROCESSED_RECEIPT", label: "Processed material received" },
  { value: "OTHER", label: "Other" },
];

export async function grnHeader(): Promise<DocField[]> {
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return [
    { name: "inwardType", label: "Type of receipt", type: "select", options: INWARD_TYPES, required: true },
    { name: "warehouseId", label: "Received at", type: "select", options: warehouses.map((w) => ({ value: w.id, label: w.name })), required: true },
    { name: "receivedAt", label: "Received on", type: "date" },
    { name: "supplierId", label: "Supplier", type: "combobox", loadUrl: "/api/lookup/suppliers", placeholder: "Search suppliers", showIf: { field: "inwardType", in: ["PURCHASE_RECEIPT", "DIRECT_INWARD", "JOB_WORK_RECEIPT", "OTHER"] } },
    { name: "purchaseOrderId", label: "Against purchase order", type: "combobox", loadUrl: "/api/lookup/purchase-orders", placeholder: "Search open POs", hint: "Picking a PO fills in its pending lines", fill: { supplierId: "supplierId", supplierId__label: "supplierName", warehouseId: "warehouseId" }, linesUrl: "/api/po-items/{value}", showIf: { field: "inwardType", in: ["PURCHASE_RECEIPT"] } },
    { name: "invoiceNo", label: "Supplier invoice no." },
    { name: "invoiceDate", label: "Invoice date", type: "date" },
    { name: "challanNo", label: "Delivery challan no." },
    { name: "vehicleNo", label: "Vehicle no.", placeholder: "MH 04 AB 1234" },
    { name: "transporter", label: "Transporter" },
    { name: "ewayBillNo", label: "E-Way Bill no." },
    { name: "remarks", label: "Remarks", type: "textarea", span: 2 },
  ];
}

export const GRN_LINES: LinesDef = {
  name: "items",
  title: "Coils received",
  description: "One row per physical coil or bundle. Leave Coil ID empty to generate one; weigh each coil and enter the actual weight.",
  addLabel: "Add coil",
  empty: { qualityStatus: "OK" },
  columns: [
    { key: "productId", label: "Product", type: "combobox", loadUrl: "/api/lookup/products", required: true, width: "250px", fill: { grade: "grade", thicknessMm: "thicknessMm", widthMm: "widthMm", coating: "coating", costPerKg: "cost" } },
    { key: "coilNo", label: "Coil ID", placeholder: "Auto", width: "130px" },
    { key: "supplierCoilNo", label: "Supplier coil no.", width: "130px" },
    { key: "heatNo", label: "Heat no.", width: "110px" },
    { key: "grade", label: "Grade", width: "100px" },
    { key: "thicknessMm", label: "Thk (mm)", type: "number", width: "95px" },
    { key: "widthMm", label: "Width (mm)", type: "number", width: "105px" },
    { key: "coating", label: "Coating", width: "95px" },
    { key: "invoiceWeightKg", label: "Invoice kg", type: "number", sum: true, unit: "kg", width: "115px" },
    { key: "actualWeightKg", label: "Actual kg", type: "number", required: true, sum: true, unit: "kg", width: "115px" },
    { key: "costPerKg", label: "Cost ₹/kg", type: "number", width: "105px" },
    { key: "locationId", label: "Location", optionsUrl: "/api/lookup/locations?warehouseId={warehouseId}", width: "150px" },
    { key: "qualityStatus", label: "Quality", type: "select", width: "150px", options: [{ value: "OK", label: "OK" }, { value: "PENDING_INSPECTION", label: "Pending inspection" }, { value: "HOLD", label: "Hold" }, { value: "REJECTED", label: "Rejected" }] },
  ],
};
