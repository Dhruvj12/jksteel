import type { LinesDef } from "@/components/client/doc-form";

const productCol = {
  key: "productId", label: "Product", type: "combobox" as const, loadUrl: "/api/lookup/products", required: true, width: "280px",
  fill: { grade: "grade", thicknessMm: "thicknessMm", widthMm: "widthMm", lengthMm: "lengthMm", coating: "coating" },
};
const specCols = [
  { key: "grade", label: "Grade", width: "110px" },
  { key: "thicknessMm", label: "Thk (mm)", type: "number" as const, width: "100px" },
  { key: "widthMm", label: "Width (mm)", type: "number" as const, width: "110px" },
  { key: "coating", label: "Coating", width: "100px" },
];

export const PO_LINES: LinesDef = {
  name: "items",
  title: "What you are ordering",
  description: "Pick a product; its grade and size fill in automatically and can be changed for this order.",
  addLabel: "Add product",
  empty: { tolerancePct: 5 },
  columns: [
    productCol, ...specCols,
    { key: "quantityCoils", label: "Coils", type: "number", width: "80px" },
    { key: "orderedWeightKg", label: "Weight (kg)", type: "number", required: true, sum: true, unit: "kg", width: "130px" },
    { key: "ratePerKg", label: "Rate ₹/kg", type: "number", width: "110px" },
    { key: "tolerancePct", label: "Tol. %", type: "number", width: "80px" },
  ],
};

export const SO_LINES: LinesDef = {
  name: "items",
  title: "What the customer ordered",
  description: "Pick a product; its grade and size fill in automatically and can be changed to the customer's requirement.",
  addLabel: "Add product",
  empty: { tolerancePct: 5 },
  columns: [
    productCol, ...specCols,
    { key: "orderedWeightKg", label: "Weight (kg)", type: "number", required: true, sum: true, unit: "kg", width: "130px" },
    { key: "ratePerKg", label: "Rate ₹/kg", type: "number", width: "110px" },
    { key: "tolerancePct", label: "Tol. %", type: "number", width: "80px" },
  ],
};

/** Turns saved order lines into form rows (Decimal → string, keeps product label for the picker). */
export function linesToRows(items: { productId: string; product: { name: string }; grade: string | null; thicknessMm: unknown; widthMm: unknown; lengthMm?: unknown; coating: string | null; orderedWeightKg: unknown; ratePerKg: unknown; tolerancePct: unknown; quantityCoils?: number | null; remarks?: string | null }[]) {
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return items.map((i) => ({
    productId: i.productId, productId__label: i.product.name, grade: s(i.grade), thicknessMm: s(i.thicknessMm), widthMm: s(i.widthMm), lengthMm: s(i.lengthMm),
    coating: s(i.coating), orderedWeightKg: s(i.orderedWeightKg), ratePerKg: s(i.ratePerKg), tolerancePct: s(i.tolerancePct), quantityCoils: s(i.quantityCoils), remarks: s(i.remarks),
  }));
}
