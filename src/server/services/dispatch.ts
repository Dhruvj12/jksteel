import { z } from "zod";
import { db, type Tx } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { availableKg, changeCoil, D, isSellable, lockCoils, settleStatus, stockTx, ZERO } from "./inventory-core";
import { recomputeSalesOrderStatus } from "./sales";
import { getSettings } from "./settings";

const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());
const optDate = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.date().optional());
const optDec = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().positive().optional());

export const dispatchSchema = z.object({
  salesOrderId: optStr,
  customerId: z.string().min(1, "Customer is required"),
  warehouseId: z.string().min(1, "Warehouse is required"),
  dispatchDate: optDate,
  vehicleNo: optStr,
  transporter: optStr,
  lrNo: optStr,
  challanNo: optStr,
  invoiceNo: optStr,
  invoiceDate: optDate,
  deliveryAddress: optStr,
  remarks: optStr,
  items: z
    .array(
      z.object({
        coilId: z.string().min(1),
        salesOrderItemId: optStr,
        plannedWeightKg: z.coerce.number().positive("Weight must be greater than 0"),
        actualWeightKg: optDec,
        remarks: optStr,
      }),
    )
    .min(1, "Select at least one coil"),
});

/** Coils on DRAFT/READY dispatches other than `exceptDispatchId`. */
async function coilsOnOpenDispatches(tx: Tx, coilIds: string[], exceptDispatchId?: string) {
  const rows = await tx.dispatchItem.findMany({
    where: { coilId: { in: coilIds }, dispatch: { status: { in: ["DRAFT", "READY"] }, id: exceptDispatchId ? { not: exceptDispatchId } : undefined } },
    include: { dispatch: { select: { dispatchNo: true } }, coil: { select: { coilNo: true } } },
  });
  return rows;
}

export async function saveDispatch(input: unknown, userId: string, dispatchId?: string) {
  const d = dispatchSchema.parse(input);
  const coilIds = d.items.map((i) => i.coilId);
  assert(new Set(coilIds).size === coilIds.length, "The same coil is listed more than once.");
  return stockTx(async (tx) => {
    const coils = await lockCoils(tx, coilIds);
    let so = null;
    if (d.salesOrderId) {
      so = await tx.salesOrder.findUniqueOrThrow({ where: { id: d.salesOrderId }, include: { items: true } });
      assert(so.customerId === d.customerId, "Customer does not match the sales order.");
      assert(!["DRAFT", "PENDING_APPROVAL", "CANCELLED", "COMPLETED"].includes(so.status), `Sales order ${so.soNo} is ${so.status} and cannot be dispatched.`);
    }
    const busy = await coilsOnOpenDispatches(tx, coilIds, dispatchId);
    if (busy.length) throw new AppError(`Coil ${busy[0].coil.coilNo} is already on open dispatch ${busy[0].dispatch.dispatchNo}.`, "CONFLICT");
    for (const it of d.items) {
      const c = coils.get(it.coilId)!;
      assert(c.warehouseId === d.warehouseId, `Coil ${c.coilNo} is not in the selected warehouse.`);
      assert(isSellable(c), `Coil ${c.coilNo} is ${c.status} and cannot be dispatched.`);
      assert(D(it.plannedWeightKg).lte(D(c.currentWeightKg)), `Coil ${c.coilNo} has only ${c.currentWeightKg} kg remaining.`);
      if (so && it.salesOrderItemId) assert(so.items.some((x) => x.id === it.salesOrderItemId), "Order line does not belong to this sales order.");
    }
    const header = {
      salesOrderId: d.salesOrderId ?? null,
      customerId: d.customerId,
      warehouseId: d.warehouseId,
      dispatchDate: d.dispatchDate ?? new Date(),
      vehicleNo: d.vehicleNo?.toUpperCase().replace(/\s+/g, "") ?? null,
      transporter: d.transporter ?? null,
      lrNo: d.lrNo ?? null,
      challanNo: d.challanNo ?? null,
      invoiceNo: d.invoiceNo ?? null,
      invoiceDate: d.invoiceDate ?? null,
      deliveryAddress: d.deliveryAddress ?? so?.deliveryAddress ?? null,
      remarks: d.remarks ?? null,
    };
    const items = d.items.map((i) => ({ coilId: i.coilId, salesOrderItemId: i.salesOrderItemId ?? null, plannedWeightKg: i.plannedWeightKg, actualWeightKg: i.actualWeightKg ?? null, remarks: i.remarks ?? null }));
    if (dispatchId) {
      await tx.$queryRaw`SELECT id FROM "Dispatch" WHERE id = ${dispatchId} FOR UPDATE`;
      const ex = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId } });
      assert(ex.status === "DRAFT" || ex.status === "READY", "Confirmed or cancelled dispatches cannot be edited.");
      await tx.dispatchItem.deleteMany({ where: { dispatchId } });
      const upd = await tx.dispatch.update({ where: { id: dispatchId }, data: { ...header, status: "DRAFT", items: { create: items } } });
      await audit(tx, { userId, action: "dispatch.update", entityType: "Dispatch", entityId: dispatchId, summary: `Updated ${ex.dispatchNo}` });
      return upd;
    }
    const dispatchNo = await nextNumber(tx, "DISPATCH");
    const created = await tx.dispatch.create({ data: { dispatchNo, ...header, createdById: userId, items: { create: items } } });
    await audit(tx, { userId, action: "dispatch.create", entityType: "Dispatch", entityId: created.id, summary: `Created ${dispatchNo} with ${items.length} coil(s)` });
    return created;
  });
}

export async function updateDispatchTransport(
  dispatchId: string,
  data: { vehicleNo?: string; transporter?: string; lrNo?: string; challanNo?: string; invoiceNo?: string; invoiceDate?: Date | null; actualWeights?: Record<string, number> },
  userId: string,
) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Dispatch" WHERE id = ${dispatchId} FOR UPDATE`;
    const ds = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId }, include: { items: true } });
    assert(ds.status === "DRAFT" || ds.status === "READY", "Dispatch is no longer editable.");
    await tx.dispatch.update({
      where: { id: dispatchId },
      data: {
        vehicleNo: data.vehicleNo !== undefined ? data.vehicleNo.toUpperCase().replace(/\s+/g, "") || null : undefined,
        transporter: data.transporter,
        lrNo: data.lrNo,
        challanNo: data.challanNo,
        invoiceNo: data.invoiceNo,
        invoiceDate: data.invoiceDate,
      },
    });
    for (const [itemId, w] of Object.entries(data.actualWeights ?? {})) {
      assert(ds.items.some((i) => i.id === itemId), "Unknown dispatch line.");
      assert(w > 0, "Actual weight must be greater than 0.");
      await tx.dispatchItem.update({ where: { id: itemId }, data: { actualWeightKg: w } });
    }
    await audit(tx, { userId, action: "dispatch.update", entityType: "Dispatch", entityId: dispatchId, summary: `Updated transport / weights on ${ds.dispatchNo}`, after: data });
  });
}

export async function markDispatchReady(dispatchId: string, userId: string) {
  return db.$transaction(async (tx) => {
    const ds = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId } });
    assert(ds.status === "DRAFT", "Only draft dispatches can be marked ready.");
    await tx.dispatch.update({ where: { id: dispatchId }, data: { status: "READY" } });
    await audit(tx, { userId, action: "dispatch.ready", entityType: "Dispatch", entityId: dispatchId, summary: `${ds.dispatchNo} verified and ready` });
  });
}

export async function cancelDispatch(dispatchId: string, userId: string, reason: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Dispatch" WHERE id = ${dispatchId} FOR UPDATE`;
    const ds = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId } });
    assert(ds.status === "DRAFT" || ds.status === "READY", "Confirmed dispatches cannot be cancelled. Record a customer return instead.");
    await tx.dispatch.update({ where: { id: dispatchId }, data: { status: "CANCELLED", ewayBillId: null, remarks: [ds.remarks, `Cancelled: ${reason}`].filter(Boolean).join("\n") } });
    if (ds.ewayBillId) await tx.eWayBill.update({ where: { id: ds.ewayBillId }, data: { status: "PENDING_VERIFICATION" } });
    await audit(tx, { userId, action: "dispatch.cancel", entityType: "Dispatch", entityId: dispatchId, summary: `Cancelled ${ds.dispatchNo}: ${reason}` });
  });
}

/**
 * CONFIRM DISPATCH & DEDUCT STOCK.
 * Transactional and idempotent: the dispatch row is locked and its status checked inside the
 * transaction, so a double-click / concurrent request / repeated E-Way Bill confirmation cannot
 * deduct stock twice. Coils are locked before balances are read so concurrent dispatches
 * cannot oversell. Uses actual dispatched weight where recorded.
 */
export async function confirmDispatch(dispatchId: string, userId: string, opts: { ewayBillId?: string; allowWithoutEwayBill?: boolean } = {}) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Dispatch" WHERE id = ${dispatchId} FOR UPDATE`;
    const ds = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId }, include: { items: true, customer: true } });
    if (ds.status === "CONFIRMED") throw new AppError(`Dispatch ${ds.dispatchNo} has already been confirmed. Stock was not deducted again.`, "ALREADY_CONFIRMED");
    if (ds.status === "CANCELLED") throw new AppError(`Dispatch ${ds.dispatchNo} is cancelled.`, "INVALID_STATE");
    assert(ds.items.length > 0, "Dispatch has no items.");

    const settings = await getSettings(tx);
    const ewbId = opts.ewayBillId ?? ds.ewayBillId ?? undefined;
    let ewbNo: string | null = null;
    if (ewbId) {
      await tx.$queryRaw`SELECT id FROM "EWayBill" WHERE id = ${ewbId} FOR UPDATE`;
      const ewb = await tx.eWayBill.findUniqueOrThrow({ where: { id: ewbId } });
      if (ewb.status === "CONFIRMED") throw new AppError(`E-Way Bill ${ewb.ewbNo ?? ""} is already confirmed against a dispatch.`, "ALREADY_CONFIRMED");
      assert(ewb.status === "MATCHED", `E-Way Bill must be verified and MATCHED before confirmation (currently ${ewb.status}).`);
      if (ewb.ewbNo) {
        const dup = await tx.eWayBill.findFirst({ where: { ewbNo: ewb.ewbNo, status: "CONFIRMED", id: { not: ewb.id } } });
        if (dup) throw new AppError(`E-Way Bill ${ewb.ewbNo} was already used for another dispatch.`, "DUPLICATE");
      }
      ewbNo = ewb.ewbNo;
    } else if (settings.dispatch.requireEwayBill && !opts.allowWithoutEwayBill) {
      throw new AppError("Company settings require a verified E-Way Bill before confirming dispatch.", "EWAY_REQUIRED");
    }

    if (ds.salesOrderId) await tx.$queryRaw`SELECT id FROM "SalesOrder" WHERE id = ${ds.salesOrderId} FOR UPDATE`;
    const coils = await lockCoils(tx, ds.items.map((i) => i.coilId));
    const activeRes = ds.salesOrderId
      ? await tx.stockReservation.findMany({ where: { salesOrderId: ds.salesOrderId, status: "ACTIVE", coilId: { in: [...coils.keys()] } } })
      : [];

    let total = ZERO;
    for (const it of ds.items) {
      const coil = coils.get(it.coilId)!;
      const w = D(it.actualWeightKg ?? it.plannedWeightKg);
      if (coil.warehouseId !== ds.warehouseId) throw new AppError(`Coil ${coil.coilNo} is no longer in the dispatch warehouse.`, "CONFLICT");
      if (!isSellable(coil)) throw new AppError(`Coil ${coil.coilNo} is ${coil.status} (quality ${coil.qualityStatus}) and cannot be dispatched.`, "UNAVAILABLE");
      if (w.gt(D(coil.currentWeightKg))) throw new AppError(`Coil ${coil.coilNo}: dispatch weight ${w} kg exceeds remaining ${coil.currentWeightKg} kg.`, "INSUFFICIENT_STOCK");

      const res = activeRes.find((r) => r.coilId === coil.id);
      const fromRes = res ? (D(res.weightKg).lt(w) ? D(res.weightKg) : w) : ZERO;
      const unreservedNeeded = w.minus(fromRes);
      if (unreservedNeeded.gt(availableKg(coil))) {
        throw new AppError(`Coil ${coil.coilNo}: ${unreservedNeeded.toFixed(3)} kg needed but only ${availableKg(coil).toFixed(3)} kg is unreserved (rest is reserved for other orders).`, "INSUFFICIENT_STOCK");
      }
      if (res) {
        const remaining = D(res.weightKg).minus(fromRes);
        await tx.stockReservation.update({
          where: { id: res.id },
          data: remaining.gt(0) ? { weightKg: remaining } : { status: "CONSUMED", releasedAt: new Date(), releasedById: userId, releaseReason: `Dispatched on ${ds.dispatchNo}` },
        });
      }
      const newCurrent = D(coil.currentWeightKg).minus(w);
      const newReserved = D(coil.reservedWeightKg).minus(fromRes);
      const status = newCurrent.isZero() ? "DISPATCHED" : settleStatus({ status: coil.status, currentWeightKg: newCurrent, originalWeightKg: D(coil.originalWeightKg), reservedWeightKg: newReserved });
      const updated = await changeCoil(tx, coil, { weightDelta: w.neg(), reservedDelta: fromRes.neg(), status }, {
        type: "OUTWARD",
        refType: "DISPATCH",
        refId: ds.id,
        refNo: ds.dispatchNo,
        documentRef: [ds.invoiceNo && `INV ${ds.invoiceNo}`, ewbNo && `EWB ${ewbNo}`, ds.challanNo && `DC ${ds.challanNo}`].filter(Boolean).join(" · ") || undefined,
        notes: `Dispatched to ${ds.customer.name}`,
        userId,
      });
      coils.set(coil.id, updated);
      if (!it.actualWeightKg) await tx.dispatchItem.update({ where: { id: it.id }, data: { actualWeightKg: w } });
      if (it.salesOrderItemId) await tx.salesOrderItem.update({ where: { id: it.salesOrderItemId }, data: { dispatchedWeightKg: { increment: w } } });
      total = total.plus(w);
    }

    await tx.dispatch.update({
      where: { id: ds.id },
      data: { status: "CONFIRMED", confirmedAt: new Date(), confirmedById: userId, ewayBillId: ewbId ?? null },
    });
    if (ewbId) {
      await tx.eWayBill.update({ where: { id: ewbId }, data: { status: "CONFIRMED", verifiedById: userId, verifiedAt: new Date(), salesOrderId: ds.salesOrderId ?? undefined } });
    }
    if (ds.salesOrderId) await recomputeSalesOrderStatus(tx, ds.salesOrderId);
    await audit(tx, {
      userId,
      action: "dispatch.confirm",
      entityType: "Dispatch",
      entityId: ds.id,
      summary: `Confirmed ${ds.dispatchNo}: ${ds.items.length} coil(s), ${total.toFixed(3)} kg deducted${ewbNo ? `, E-Way Bill ${ewbNo}` : ""}`,
    });
    return { dispatchNo: ds.dispatchNo, totalKg: Number(total.toString()) };
  });
}
