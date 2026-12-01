import "server-only";
import { db } from "@/lib/db";

/** Pending purchase-order lines shaped as GRN form rows. */
export async function poItemsAsGrnRows(poId: string) {
  const items = await db.purchaseOrderItem.findMany({ where: { purchaseOrderId: poId }, include: { product: true } });
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  return items
    .map((i) => ({ i, pending: Number(i.orderedWeightKg) - Number(i.receivedWeightKg) }))
    .filter((x) => x.pending > 0.001)
    .map(({ i, pending }) => ({
      purchaseOrderItemId: i.id, productId: i.productId, productId__label: i.product.name, grade: s(i.grade), thicknessMm: s(i.thicknessMm), widthMm: s(i.widthMm),
      lengthMm: s(i.lengthMm), coating: s(i.coating), invoiceWeightKg: "", actualWeightKg: "", costPerKg: s(i.ratePerKg), qualityStatus: "OK",
      remarks: `PO line: ${pending.toLocaleString("en-IN")} kg pending`,
    }));
}

/** Active reservations of a sales order shaped as dispatch form rows. */
export async function soReservationsAsDispatchRows(soId: string) {
  const res = await db.stockReservation.findMany({ where: { salesOrderId: soId, status: "ACTIVE" }, include: { coil: { include: { product: true } } }, orderBy: { reservedAt: "asc" } });
  return res.map((r) => ({
    coilId: r.coilId,
    coilId__label: `${r.coil.coilNo} · ${r.coil.grade ?? r.coil.product.name}`,
    salesOrderItemId: r.salesOrderItemId ?? "",
    plannedWeightKg: String(r.weightKg),
    actualWeightKg: "",
  }));
}
