import { z } from "zod";
import type { SOStatus } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { availableKg, changeCoil, D, isSellable, lockCoils, stockTx, ZERO } from "./inventory-core";

const optDec = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().optional());
const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());

export const soItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  grade: optStr,
  thicknessMm: optDec,
  widthMm: optDec,
  lengthMm: optDec,
  coating: optStr,
  orderedWeightKg: z.coerce.number().positive("Ordered weight must be greater than 0"),
  ratePerKg: optDec,
  tolerancePct: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).max(50).optional()),
  remarks: optStr,
});

export const soSchema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  customerGstin: optStr,
  orderDate: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.date().optional()),
  customerPoNo: optStr,
  warehouseId: optStr,
  deliveryAddress: optStr,
  deliveryNotes: optStr,
  expectedDispatch: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.date().optional()),
  remarks: optStr,
  items: z.array(soItemSchema).min(1, "Add at least one item"),
});

export async function saveSalesOrder(input: unknown, userId: string, soId?: string) {
  const d = soSchema.parse(input);
  return db.$transaction(async (tx) => {
    const customer = await tx.customer.findUniqueOrThrow({ where: { id: d.customerId } });
    const header = {
      customerId: d.customerId,
      customerGstin: d.customerGstin ?? customer.gstin,
      orderDate: d.orderDate ?? new Date(),
      customerPoNo: d.customerPoNo ?? null,
      warehouseId: d.warehouseId ?? null,
      deliveryAddress: d.deliveryAddress ?? customer.billingAddress,
      deliveryNotes: d.deliveryNotes ?? null,
      expectedDispatch: d.expectedDispatch ?? null,
      remarks: d.remarks ?? null,
    };
    const items = d.items.map((i) => ({ ...i, tolerancePct: i.tolerancePct ?? 5 }));
    if (soId) {
      const so = await tx.salesOrder.findUniqueOrThrow({ where: { id: soId } });
      assert(["DRAFT", "PENDING_APPROVAL"].includes(so.status), "Only draft or pending sales orders can be edited.");
      await tx.salesOrderItem.deleteMany({ where: { salesOrderId: soId } });
      const updated = await tx.salesOrder.update({ where: { id: soId }, data: { ...header, items: { create: items } } });
      await audit(tx, { userId, action: "so.update", entityType: "SalesOrder", entityId: soId, summary: `Updated ${so.soNo}` });
      return updated;
    }
    const soNo = await nextNumber(tx, "SO");
    const so = await tx.salesOrder.create({ data: { soNo, ...header, createdById: userId, items: { create: items } } });
    await audit(tx, { userId, action: "so.create", entityType: "SalesOrder", entityId: so.id, summary: `Created ${soNo} for ${customer.name}` });
    return so;
  });
}

const ALLOCATABLE: SOStatus[] = ["CONFIRMED", "PENDING_ALLOCATION", "PARTIALLY_ALLOCATED", "ALLOCATED", "PARTIALLY_DISPATCHED"];
export const OPEN_SO_STATUSES = ALLOCATABLE;

export async function transitionSalesOrder(soId: string, action: "submit" | "confirm" | "cancel" | "complete", userId: string, note?: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SalesOrder" WHERE id = ${soId} FOR UPDATE`;
    const so = await tx.salesOrder.findUniqueOrThrow({ where: { id: soId }, include: { items: true, reservations: { where: { status: "ACTIVE" } } } });
    const from = so.status;
    let to: SOStatus;
    switch (action) {
      case "submit":
        assert(from === "DRAFT", "Only draft orders can be submitted.");
        to = "PENDING_APPROVAL";
        break;
      case "confirm":
        assert(from === "DRAFT" || from === "PENDING_APPROVAL", `Cannot confirm an order in status ${from}.`);
        to = "CONFIRMED";
        break;
      case "complete":
        assert(["DISPATCHED", "PARTIALLY_DISPATCHED"].includes(from), "Only dispatched orders can be marked complete.");
        assert(so.reservations.length === 0 || from === "DISPATCHED", "Release open reservations before short-closing this order.");
        to = "COMPLETED";
        break;
      case "cancel": {
        const dispatched = so.items.some((i) => D(i.dispatchedWeightKg).gt(0));
        assert(!dispatched, "This order has dispatches and cannot be cancelled. Mark it complete (short-close) instead.");
        to = "CANCELLED";
        break;
      }
    }
    if (action === "cancel" || action === "complete") {
      for (const r of so.reservations) await releaseReservationTx(tx, r.id, userId, `Order ${action === "cancel" ? "cancelled" : "closed"}`);
    }
    await tx.salesOrder.update({ where: { id: soId }, data: { status: to } });
    if (to === "CONFIRMED") await recomputeSalesOrderStatus(tx, soId);
    await audit(tx, { userId, action: `so.${action}`, entityType: "SalesOrder", entityId: soId, summary: `${so.soNo}: ${from} → ${to}${note ? ` (${note})` : ""}` });
  });
}

/** Derives allocation/dispatch status from reservations and dispatched weights. */
export async function recomputeSalesOrderStatus(tx: Tx, soId: string): Promise<SOStatus> {
  const so = await tx.salesOrder.findUniqueOrThrow({
    where: { id: soId },
    include: { items: { include: { reservations: { where: { status: "ACTIVE" } } } } },
  });
  if (!ALLOCATABLE.includes(so.status) && so.status !== "DISPATCHED") return so.status;
  const done = (i: (typeof so.items)[number], qty: ReturnType<typeof D>) => qty.gte(D(i.orderedWeightKg).mul(D(100).minus(D(i.tolerancePct))).div(100));
  const dispatchedAny = so.items.some((i) => D(i.dispatchedWeightKg).gt(0));
  const dispatchedAll = so.items.every((i) => done(i, D(i.dispatchedWeightKg)));
  const covered = (i: (typeof so.items)[number]) => D(i.dispatchedWeightKg).plus(i.reservations.reduce((s, r) => s.plus(D(r.weightKg)), ZERO));
  const allocAll = so.items.every((i) => done(i, covered(i)));
  const allocAny = so.items.some((i) => i.reservations.length > 0);
  let status: SOStatus;
  if (dispatchedAll) status = "DISPATCHED";
  else if (dispatchedAny) status = "PARTIALLY_DISPATCHED";
  else if (allocAll) status = "ALLOCATED";
  else if (allocAny) status = "PARTIALLY_ALLOCATED";
  else status = "PENDING_ALLOCATION";
  if (status !== so.status) await tx.salesOrder.update({ where: { id: soId }, data: { status } });
  return status;
}

export type SpecCheck = { field: string; expected: string; actual: string }[];

/** Compares a coil against an order line specification (used for warnings & E-Way Bill validation). */
export function compareSpec(
  item: { productId: string; grade: string | null; thicknessMm: unknown; widthMm: unknown },
  coil: { productId: string; grade: string | null; thicknessMm: unknown; widthMm: unknown },
  tol = { thicknessMm: 0.02, widthMm: 1 },
): SpecCheck {
  const out: SpecCheck = [];
  if (item.productId !== coil.productId) out.push({ field: "product", expected: item.productId, actual: coil.productId });
  if (item.grade && coil.grade && item.grade.trim().toUpperCase() !== coil.grade.trim().toUpperCase()) out.push({ field: "grade", expected: item.grade, actual: coil.grade });
  const n = (x: unknown) => (x === null || x === undefined ? null : Number(String(x)));
  const it = n(item.thicknessMm), ct = n(coil.thicknessMm);
  if (it !== null && ct !== null && Math.abs(it - ct) > tol.thicknessMm) out.push({ field: "thickness", expected: `${it}`, actual: `${ct}` });
  const iw = n(item.widthMm), cw = n(coil.widthMm);
  if (iw !== null && cw !== null && Math.abs(iw - cw) > tol.widthMm) out.push({ field: "width", expected: `${iw}`, actual: `${cw}` });
  return out;
}

const reserveSchema = z.object({
  salesOrderId: z.string().min(1),
  salesOrderItemId: z.string().min(1),
  coilId: z.string().min(1),
  weightKg: z.coerce.number().positive("Reserved weight must be greater than 0"),
  notes: z.string().optional(),
  allowSpecMismatch: z.boolean().optional(),
});

/** Reserves weight on a coil for a sales order line. Locks the coil; cannot exceed available stock. */
export async function reserveStock(input: unknown, userId: string) {
  const d = reserveSchema.parse(input);
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "SalesOrder" WHERE id = ${d.salesOrderId} FOR UPDATE`;
    const so = await tx.salesOrder.findUniqueOrThrow({ where: { id: d.salesOrderId }, include: { items: true } });
    assert(ALLOCATABLE.includes(so.status), `Sales order ${so.soNo} is ${so.status}; confirm it before reserving stock.`);
    const item = so.items.find((i) => i.id === d.salesOrderItemId);
    assert(item, "Order line not found on this sales order.");
    const coil = (await lockCoils(tx, [d.coilId])).get(d.coilId)!;
    assert(isSellable(coil), `Coil ${coil.coilNo} is ${coil.status}${coil.qualityStatus !== "OK" ? ` / quality ${coil.qualityStatus}` : ""} and cannot be reserved.`);
    if (so.warehouseId) assert(coil.warehouseId === so.warehouseId, `Coil ${coil.coilNo} is not in the order's warehouse.`);
    const avail = availableKg(coil);
    if (D(d.weightKg).gt(avail)) throw new AppError(`Only ${avail.toFixed(3)} kg is available on ${coil.coilNo}.`, "INSUFFICIENT_STOCK");
    const mism = compareSpec(item, coil);
    if (mism.length && !d.allowSpecMismatch) {
      throw new AppError(`Coil ${coil.coilNo} does not match the order line: ${mism.map((m) => `${m.field} (${m.actual} vs ${m.expected})`).join(", ")}.`, "SPEC_MISMATCH", mism);
    }
    const existing = await tx.stockReservation.findFirst({ where: { coilId: coil.id, salesOrderId: so.id, status: "ACTIVE" } });
    assert(!existing, `Coil ${coil.coilNo} is already reserved for ${so.soNo}. Modify the existing reservation instead.`);
    const res = await tx.stockReservation.create({
      data: { coilId: coil.id, salesOrderId: so.id, salesOrderItemId: item.id, weightKg: d.weightKg, notes: d.notes, reservedById: userId },
    });
    await changeCoil(tx, coil, { reservedDelta: d.weightKg }, { type: "RESERVATION", refType: "SALES_ORDER", refId: so.id, refNo: so.soNo, notes: d.notes, userId });
    await recomputeSalesOrderStatus(tx, so.id);
    await audit(tx, { userId, action: "reservation.create", entityType: "StockReservation", entityId: res.id, summary: `Reserved ${d.weightKg} kg of ${coil.coilNo} for ${so.soNo}` });
    return res;
  });
}

export async function modifyReservation(reservationId: string, newWeightKg: number, userId: string) {
  assert(newWeightKg > 0, "Weight must be greater than 0. Release the reservation instead.");
  return stockTx(async (tx) => {
    const r0 = await tx.stockReservation.findUniqueOrThrow({ where: { id: reservationId } });
    const coil = (await lockCoils(tx, [r0.coilId])).get(r0.coilId)!;
    const r = await tx.stockReservation.findUniqueOrThrow({ where: { id: reservationId }, include: { salesOrder: true } });
    assert(r.status === "ACTIVE", "Only active reservations can be modified.");
    const delta = D(newWeightKg).minus(D(r.weightKg));
    if (delta.gt(0) && delta.gt(availableKg(coil))) throw new AppError(`Only ${availableKg(coil).toFixed(3)} kg more is available on ${coil.coilNo}.`, "INSUFFICIENT_STOCK");
    await tx.stockReservation.update({ where: { id: r.id }, data: { weightKg: newWeightKg } });
    await changeCoil(tx, coil, { reservedDelta: delta }, {
      type: delta.gt(0) ? "RESERVATION" : "RESERVATION_RELEASE",
      refType: "SALES_ORDER", refId: r.salesOrderId, refNo: r.salesOrder.soNo,
      notes: `Reservation modified ${r.weightKg} → ${newWeightKg} kg`, userId,
    });
    await recomputeSalesOrderStatus(tx, r.salesOrderId);
    await audit(tx, { userId, action: "reservation.modify", entityType: "StockReservation", entityId: r.id, before: { weightKg: r.weightKg }, after: { weightKg: newWeightKg }, summary: `Modified reservation on ${coil.coilNo}` });
  });
}

async function releaseReservationTx(tx: Tx, reservationId: string, userId: string, reason: string) {
  const r0 = await tx.stockReservation.findUniqueOrThrow({ where: { id: reservationId } });
  const coil = (await lockCoils(tx, [r0.coilId])).get(r0.coilId)!;
  const r = await tx.stockReservation.findUniqueOrThrow({ where: { id: reservationId }, include: { salesOrder: true } });
  assert(r.status === "ACTIVE", "Reservation is not active.");
  await tx.stockReservation.update({ where: { id: r.id }, data: { status: "RELEASED", releasedAt: new Date(), releasedById: userId, releaseReason: reason } });
  await changeCoil(tx, coil, { reservedDelta: D(r.weightKg).neg() }, { type: "RESERVATION_RELEASE", refType: "SALES_ORDER", refId: r.salesOrderId, refNo: r.salesOrder.soNo, notes: reason, userId });
  await audit(tx, { userId, action: "reservation.release", entityType: "StockReservation", entityId: r.id, summary: `Released ${r.weightKg} kg on ${coil.coilNo} (${reason})` });
  return r;
}

export async function releaseReservation(reservationId: string, userId: string, reason = "Released by user") {
  return stockTx(async (tx) => {
    const r = await releaseReservationTx(tx, reservationId, userId, reason);
    await recomputeSalesOrderStatus(tx, r.salesOrderId);
  });
}
