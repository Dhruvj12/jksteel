// Stock transfers, adjustments, returns and coil-level maintenance.
import { z } from "zod";
import type { CoilStatus, QualityStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { availableKg, changeCoil, D, isSellable, lockCoils, settleStatus, stockTx, SELLABLE_STATUSES, TERMINAL_STATUSES } from "./inventory-core";
import { getSettings } from "./settings";

const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());

// ---------------------------------------------------------------------------
// Stock transfers: REQUESTED → IN_TRANSIT → COMPLETED. While in transit the coil
// remains in the source warehouse with status IN_TRANSIT, so it is never counted twice.
// ---------------------------------------------------------------------------

export const transferSchema = z.object({
  fromWarehouseId: z.string().min(1),
  toWarehouseId: z.string().min(1),
  vehicleNo: optStr,
  remarks: optStr,
  items: z.array(z.object({ coilId: z.string().min(1), toLocationId: optStr })).min(1, "Select at least one coil"),
});

export async function createTransfer(input: unknown, userId: string) {
  const d = transferSchema.parse(input);
  assert(d.fromWarehouseId !== d.toWarehouseId, "Source and destination warehouses must be different.");
  return stockTx(async (tx) => {
    const coils = await lockCoils(tx, d.items.map((i) => i.coilId));
    for (const c of coils.values()) {
      assert(c.warehouseId === d.fromWarehouseId, `Coil ${c.coilNo} is not in the source warehouse.`);
      assert(SELLABLE_STATUSES.includes(c.status) || ["QUALITY_HOLD", "QUARANTINED", "DAMAGED"].includes(c.status), `Coil ${c.coilNo} is ${c.status} and cannot be transferred.`);
    }
    const open = await tx.stockTransferItem.findFirst({ where: { coilId: { in: [...coils.keys()] }, transfer: { status: { in: ["REQUESTED", "IN_TRANSIT"] } } }, include: { coil: true, transfer: true } });
    if (open) throw new AppError(`Coil ${open.coil.coilNo} is already on open transfer ${open.transfer.transferNo}.`, "CONFLICT");
    for (const i of d.items) {
      if (i.toLocationId) {
        const l = await tx.location.findUniqueOrThrow({ where: { id: i.toLocationId } });
        assert(l.warehouseId === d.toWarehouseId, `Location ${l.code} is not in the destination warehouse.`);
      }
    }
    const transferNo = await nextNumber(tx, "TRANSFER");
    const t = await tx.stockTransfer.create({
      data: {
        transferNo, fromWarehouseId: d.fromWarehouseId, toWarehouseId: d.toWarehouseId, vehicleNo: d.vehicleNo, remarks: d.remarks, requestedById: userId,
        items: { create: d.items.map((i) => { const c = coils.get(i.coilId)!; return { coilId: c.id, weightKg: c.currentWeightKg, fromLocationId: c.locationId, toLocationId: i.toLocationId }; }) },
      },
    });
    await audit(tx, { userId, action: "transfer.create", entityType: "StockTransfer", entityId: t.id, summary: `Requested ${transferNo} (${d.items.length} coil(s))` });
    return t;
  });
}

export async function dispatchTransfer(transferId: string, userId: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StockTransfer" WHERE id = ${transferId} FOR UPDATE`;
    const t = await tx.stockTransfer.findUniqueOrThrow({ where: { id: transferId }, include: { items: true, toWarehouse: true } });
    assert(t.status === "REQUESTED", `Transfer ${t.transferNo} is ${t.status}.`);
    const coils = await lockCoils(tx, t.items.map((i) => i.coilId));
    for (const it of t.items) {
      const c = coils.get(it.coilId)!;
      assert(c.warehouseId === t.fromWarehouseId, `Coil ${c.coilNo} has moved since the transfer was requested.`);
      assert(!TERMINAL_STATUSES.includes(c.status) && c.status !== "IN_PROCESSING" && c.status !== "IN_TRANSIT", `Coil ${c.coilNo} is ${c.status}.`);
      await tx.stockTransferItem.update({ where: { id: it.id }, data: { statusBefore: c.status, weightKg: c.currentWeightKg } });
      await changeCoil(tx, c, { status: "IN_TRANSIT" }, {
        type: "TRANSFER_OUT", refType: "TRANSFER", refId: t.id, refNo: t.transferNo, quantityOverride: D(c.currentWeightKg).neg(),
        notes: `In transit to ${t.toWarehouse.name}`, userId,
      });
    }
    await tx.stockTransfer.update({ where: { id: transferId }, data: { status: "IN_TRANSIT", dispatchedById: userId, dispatchedAt: new Date() } });
    await audit(tx, { userId, action: "transfer.dispatch", entityType: "StockTransfer", entityId: transferId, summary: `${t.transferNo} dispatched` });
  });
}

export async function receiveTransfer(transferId: string, userId: string, locations: Record<string, string | null> = {}) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StockTransfer" WHERE id = ${transferId} FOR UPDATE`;
    const t = await tx.stockTransfer.findUniqueOrThrow({ where: { id: transferId }, include: { items: true, fromWarehouse: true } });
    assert(t.status === "IN_TRANSIT", `Transfer ${t.transferNo} must be in transit to receive (currently ${t.status}).`);
    const coils = await lockCoils(tx, t.items.map((i) => i.coilId));
    for (const it of t.items) {
      const c = coils.get(it.coilId)!;
      assert(c.status === "IN_TRANSIT" && c.warehouseId === t.fromWarehouseId, `Coil ${c.coilNo} is not in transit on this transfer.`);
      const loc = locations[it.coilId] ?? it.toLocationId ?? null;
      if (loc) {
        const l = await tx.location.findUniqueOrThrow({ where: { id: loc } });
        assert(l.warehouseId === t.toWarehouseId, `Location ${l.code} is not in the destination warehouse.`);
      }
      const base = (it.statusBefore ?? "AVAILABLE") as CoilStatus;
      const status = SELLABLE_STATUSES.includes(base) ? settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) }) : base;
      await changeCoil(tx, c, { status, warehouseId: t.toWarehouseId, locationId: loc }, {
        type: "TRANSFER_IN", refType: "TRANSFER", refId: t.id, refNo: t.transferNo, quantityOverride: D(c.currentWeightKg),
        notes: `Received from ${t.fromWarehouse.name}`, userId,
      });
      await tx.stockTransferItem.update({ where: { id: it.id }, data: { toLocationId: loc } });
    }
    await tx.stockTransfer.update({ where: { id: transferId }, data: { status: "COMPLETED", receivedById: userId, receivedAt: new Date() } });
    await audit(tx, { userId, action: "transfer.receive", entityType: "StockTransfer", entityId: transferId, summary: `${t.transferNo} received` });
  });
}

export async function cancelTransfer(transferId: string, userId: string, reason: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StockTransfer" WHERE id = ${transferId} FOR UPDATE`;
    const t = await tx.stockTransfer.findUniqueOrThrow({ where: { id: transferId }, include: { items: true } });
    assert(t.status === "REQUESTED" || t.status === "IN_TRANSIT", "Only open transfers can be cancelled.");
    if (t.status === "IN_TRANSIT") {
      const coils = await lockCoils(tx, t.items.map((i) => i.coilId));
      for (const it of t.items) {
        const c = coils.get(it.coilId)!;
        const base = (it.statusBefore ?? "AVAILABLE") as CoilStatus;
        const status = SELLABLE_STATUSES.includes(base) ? settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) }) : base;
        await changeCoil(tx, c, { status }, { type: "TRANSFER_IN", refType: "TRANSFER", refId: t.id, refNo: t.transferNo, quantityOverride: D(c.currentWeightKg), notes: `Transfer cancelled, returned to source: ${reason}`, userId });
      }
    }
    await tx.stockTransfer.update({ where: { id: transferId }, data: { status: "CANCELLED", remarks: [t.remarks, `Cancelled: ${reason}`].filter(Boolean).join("\n") } });
    await audit(tx, { userId, action: "transfer.cancel", entityType: "StockTransfer", entityId: transferId, summary: `Cancelled ${t.transferNo}: ${reason}` });
  });
}

// ---------------------------------------------------------------------------
// Stock adjustments — never silent: request → (approval) → apply with movement.
// ---------------------------------------------------------------------------

export const adjustmentSchema = z.object({
  coilId: z.string().min(1),
  reason: z.enum(["WEIGHT_CORRECTION", "DAMAGED", "MISSING", "SCRAP", "PHYSICAL_RECONCILIATION", "QUALITY_CHANGE", "OTHER"]),
  reasonNote: z.string().trim().min(3, "Explain the reason for this adjustment"),
  newWeightKg: z.coerce.number().min(0),
  newStatus: z.preprocess((v) => (v === "" ? undefined : v), z.enum(["AVAILABLE", "DAMAGED", "QUARANTINED", "QUALITY_HOLD", "ARCHIVED"]).optional()),
});

export async function requestAdjustment(input: unknown, userId: string, canApprove: boolean) {
  const d = adjustmentSchema.parse(input);
  const adj = await db.$transaction(async (tx) => {
    const coil = await tx.inventoryCoil.findUniqueOrThrow({ where: { id: d.coilId } });
    assert(!TERMINAL_STATUSES.includes(coil.status), `Coil ${coil.coilNo} is ${coil.status}; adjustments apply to stock on hand.`);
    assert(!D(d.newWeightKg).eq(D(coil.currentWeightKg)) || d.newStatus, "New weight equals current weight and no status change was given.");
    assert(D(d.newWeightKg).lte(D(coil.originalWeightKg).mul(1.1)), "New weight is more than 10% above the coil's original weight. Check the value.");
    const pending = await tx.stockAdjustment.findFirst({ where: { coilId: coil.id, status: "PENDING" } });
    assert(!pending, `Coil ${coil.coilNo} already has a pending adjustment (${pending?.adjustmentNo}).`);
    const adjustmentNo = await nextNumber(tx, "ADJUSTMENT");
    const a = await tx.stockAdjustment.create({
      data: { adjustmentNo, coilId: coil.id, reason: d.reason, reasonNote: d.reasonNote, oldWeightKg: coil.currentWeightKg, newWeightKg: d.newWeightKg, oldStatus: coil.status, newStatus: d.newStatus, requestedById: userId },
    });
    await audit(tx, { userId, action: "adjustment.request", entityType: "StockAdjustment", entityId: a.id, summary: `${adjustmentNo}: ${coil.coilNo} ${coil.currentWeightKg} → ${d.newWeightKg} kg (${d.reason})` });
    return a;
  });
  const settings = await getSettings();
  if (!settings.adjustments.requireApproval || canApprove) {
    if (!settings.adjustments.requireApproval) await decideAdjustment(adj.id, "APPROVED", userId, "Auto-applied (approval not required)");
  }
  return adj;
}

export async function decideAdjustment(adjustmentId: string, decision: "APPROVED" | "REJECTED", userId: string, note?: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "StockAdjustment" WHERE id = ${adjustmentId} FOR UPDATE`;
    const a = await tx.stockAdjustment.findUniqueOrThrow({ where: { id: adjustmentId } });
    assert(a.status === "PENDING", `Adjustment ${a.adjustmentNo} has already been ${a.status.toLowerCase()}.`);
    if (decision === "REJECTED") {
      await tx.stockAdjustment.update({ where: { id: a.id }, data: { status: "REJECTED", approvedById: userId, decidedAt: new Date(), decisionNote: note } });
      await audit(tx, { userId, action: "adjustment.reject", entityType: "StockAdjustment", entityId: a.id, summary: `Rejected ${a.adjustmentNo}${note ? `: ${note}` : ""}` });
      return;
    }
    const coil = (await lockCoils(tx, [a.coilId])).get(a.coilId)!;
    if (!D(coil.currentWeightKg).eq(D(a.oldWeightKg))) {
      throw new AppError(`Coil ${coil.coilNo} has changed since this adjustment was requested (${a.oldWeightKg} → now ${coil.currentWeightKg} kg). Reject it and raise a new one.`, "STALE");
    }
    const delta = D(a.newWeightKg).minus(D(coil.currentWeightKg));
    if (D(a.newWeightKg).lt(D(coil.reservedWeightKg))) throw new AppError(`New weight is below the ${coil.reservedWeightKg} kg reserved on this coil. Release reservations first.`, "INSUFFICIENT_STOCK");
    let status: CoilStatus | undefined = a.newStatus ?? undefined;
    if (D(a.newWeightKg).isZero()) status = "ARCHIVED";
    else if (status === "AVAILABLE") status = settleStatus({ status: "AVAILABLE", currentWeightKg: D(a.newWeightKg), originalWeightKg: D(coil.originalWeightKg), reservedWeightKg: D(coil.reservedWeightKg) });
    await changeCoil(tx, coil, { weightDelta: delta, status, qualityStatus: status === "AVAILABLE" ? "OK" : undefined }, {
      type: a.reason === "SCRAP" ? "SCRAP" : "ADJUSTMENT", refType: "ADJUSTMENT", refId: a.id, refNo: a.adjustmentNo,
      notes: `${a.reason.replace(/_/g, " ").toLowerCase()}: ${a.reasonNote}`, userId,
    });
    if (a.reason === "SCRAP" && delta.isNegative()) {
      await tx.scrapRecord.create({ data: { coilId: coil.id, scrapType: "ADJUSTMENT", weightKg: delta.neg(), warehouseId: coil.warehouseId, notes: a.reasonNote, createdById: userId } });
    }
    await tx.stockAdjustment.update({ where: { id: a.id }, data: { status: "APPROVED", approvedById: userId, decidedAt: new Date(), decisionNote: note } });
    await audit(tx, { userId, action: "adjustment.apply", entityType: "StockAdjustment", entityId: a.id, before: { weightKg: a.oldWeightKg, status: a.oldStatus }, after: { weightKg: a.newWeightKg, status }, summary: `Applied ${a.adjustmentNo} on ${coil.coilNo}` });
  });
}

// ---------------------------------------------------------------------------
// Returns
// ---------------------------------------------------------------------------

export const customerReturnSchema = z.object({
  customerId: z.string().min(1),
  dispatchId: optStr,
  warehouseId: z.string().min(1),
  reason: z.string().trim().min(3),
  vehicleNo: optStr,
  documentRef: optStr,
  remarks: optStr,
  items: z.array(z.object({ coilId: z.string().min(1), weightKg: z.coerce.number().positive(), locationId: optStr })).min(1),
});

/** Customer return: weight comes back onto the original coil record, status RETURNED, pending inspection (not sellable). */
export async function receiveCustomerReturn(input: unknown, userId: string) {
  const d = customerReturnSchema.parse(input);
  return stockTx(async (tx) => {
    const coils = await lockCoils(tx, d.items.map((i) => i.coilId));
    for (const it of d.items) {
      const c = coils.get(it.coilId)!;
      const shipped = await tx.dispatchItem.findMany({ where: { coilId: c.id, dispatch: { status: "CONFIRMED", customerId: d.customerId } } });
      assert(shipped.length > 0, `Coil ${c.coilNo} was never dispatched to this customer.`);
      const shippedKg = shipped.reduce((s, x) => s.plus(D(x.actualWeightKg ?? x.plannedWeightKg)), D(0));
      const prior = await tx.returnItem.findMany({ where: { coilId: c.id, return: { type: "CUSTOMER_RETURN", customerId: d.customerId, status: { not: "CANCELLED" } } } });
      const priorKg = prior.reduce((s, x) => s.plus(D(x.weightKg)), D(0));
      assert(D(it.weightKg).lte(shippedKg.minus(priorKg)), `Coil ${c.coilNo}: return of ${it.weightKg} kg exceeds the ${shippedKg.minus(priorKg)} kg dispatched and not yet returned.`);
      assert(D(c.currentWeightKg).plus(D(it.weightKg)).lte(D(c.originalWeightKg)), `Coil ${c.coilNo}: returned weight would exceed its original weight.`);
    }
    const returnNo = await nextNumber(tx, "RETURN");
    const r = await tx.return.create({
      data: { returnNo, type: "CUSTOMER_RETURN", status: "RECEIVED", customerId: d.customerId, dispatchId: d.dispatchId, reason: d.reason, vehicleNo: d.vehicleNo, documentRef: d.documentRef, remarks: d.remarks, createdById: userId, items: { create: d.items.map((i) => ({ coilId: i.coilId, weightKg: i.weightKg })) } },
    });
    for (const it of d.items) {
      const c = coils.get(it.coilId)!;
      await changeCoil(tx, c, { weightDelta: it.weightKg, status: "RETURNED", qualityStatus: "PENDING_INSPECTION", warehouseId: d.warehouseId, locationId: it.locationId ?? null }, {
        type: "RETURN_IN", refType: "RETURN", refId: r.id, refNo: returnNo, documentRef: d.documentRef, notes: `Customer return: ${d.reason}`, userId,
      });
    }
    await audit(tx, { userId, action: "return.customer", entityType: "Return", entityId: r.id, summary: `${returnNo}: ${d.items.length} coil(s) returned by customer, pending inspection` });
    return r;
  });
}

export async function inspectReturn(returnId: string, decisions: { itemId: string; condition: "GOOD" | "DAMAGED" | "REJECTED"; note?: string }[], userId: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Return" WHERE id = ${returnId} FOR UPDATE`;
    const r = await tx.return.findUniqueOrThrow({ where: { id: returnId }, include: { items: true } });
    assert(r.type === "CUSTOMER_RETURN" && r.status === "RECEIVED", "Only received customer returns can be inspected.");
    assert(decisions.length === r.items.length, "Record an inspection result for every returned coil.");
    const coils = await lockCoils(tx, r.items.map((i) => i.coilId));
    for (const dcs of decisions) {
      const it = r.items.find((x) => x.id === dcs.itemId);
      assert(it, "Unknown return line.");
      const c = coils.get(it.coilId)!;
      let status: CoilStatus;
      let q: QualityStatus;
      if (dcs.condition === "GOOD") {
        q = "OK";
        status = settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) });
      } else if (dcs.condition === "DAMAGED") { q = "HOLD"; status = "DAMAGED"; }
      else { q = "REJECTED"; status = "QUARANTINED"; }
      await changeCoil(tx, c, { status, qualityStatus: q }, { type: "STATUS_CHANGE", refType: "RETURN", refId: r.id, refNo: r.returnNo, notes: `Return inspection: ${dcs.condition}${dcs.note ? ` (${dcs.note})` : ""}`, userId });
      await tx.returnItem.update({ where: { id: it.id }, data: { condition: dcs.condition, inspectionNote: dcs.note } });
    }
    await tx.return.update({ where: { id: returnId }, data: { status: "INSPECTED" } });
    await audit(tx, { userId, action: "return.inspect", entityType: "Return", entityId: returnId, summary: `Inspected ${r.returnNo}` });
  });
}

export const supplierReturnSchema = z.object({
  supplierId: z.string().min(1),
  reason: z.string().trim().min(3),
  vehicleNo: optStr,
  documentRef: optStr,
  remarks: optStr,
  items: z.array(z.object({ coilId: z.string().min(1), weightKg: z.coerce.number().positive() })).min(1),
});

/** Supplier return: material leaves stock back to the supplier. */
export async function sendSupplierReturn(input: unknown, userId: string) {
  const d = supplierReturnSchema.parse(input);
  return stockTx(async (tx) => {
    const coils = await lockCoils(tx, d.items.map((i) => i.coilId));
    const returnNo = await nextNumber(tx, "RETURN");
    const r = await tx.return.create({
      data: { returnNo, type: "SUPPLIER_RETURN", status: "DISPATCHED", supplierId: d.supplierId, reason: d.reason, vehicleNo: d.vehicleNo, documentRef: d.documentRef, remarks: d.remarks, createdById: userId, items: { create: d.items.map((i) => ({ coilId: i.coilId, weightKg: i.weightKg })) } },
    });
    for (const it of d.items) {
      const c = coils.get(it.coilId)!;
      assert(!TERMINAL_STATUSES.includes(c.status) && c.status !== "IN_PROCESSING" && c.status !== "IN_TRANSIT", `Coil ${c.coilNo} is ${c.status} and cannot be returned.`);
      const free = D(c.currentWeightKg).minus(D(c.reservedWeightKg));
      assert(D(it.weightKg).lte(free), `Coil ${c.coilNo}: only ${free} kg is unreserved.`);
      const newCurrent = D(c.currentWeightKg).minus(D(it.weightKg));
      const status: CoilStatus | undefined = newCurrent.isZero() ? "ARCHIVED" : undefined;
      await changeCoil(tx, c, { weightDelta: D(it.weightKg).neg(), status }, { type: "RETURN_OUT", refType: "RETURN", refId: r.id, refNo: returnNo, documentRef: d.documentRef, notes: `Returned to supplier: ${d.reason}`, userId });
    }
    await audit(tx, { userId, action: "return.supplier", entityType: "Return", entityId: r.id, summary: `${returnNo}: ${d.items.length} coil(s) returned to supplier` });
    return r;
  });
}

// ---------------------------------------------------------------------------
// Coil maintenance
// ---------------------------------------------------------------------------

export async function setCoilQuality(coilId: string, quality: QualityStatus, note: string, userId: string) {
  return stockTx(async (tx) => {
    const c = (await lockCoils(tx, [coilId])).get(coilId)!;
    assert(!TERMINAL_STATUSES.includes(c.status) && !["IN_PROCESSING", "IN_TRANSIT", "ARCHIVED"].includes(c.status), `Coil ${c.coilNo} is ${c.status}; quality cannot be changed now.`);
    let status: CoilStatus;
    if (quality === "OK") status = settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) });
    else if (quality === "REJECTED") status = "QUARANTINED";
    else status = "QUALITY_HOLD";
    if (quality !== "OK") assert(D(c.reservedWeightKg).isZero(), `Coil ${c.coilNo} has reservations. Release them before placing it on hold.`);
    await changeCoil(tx, c, { status, qualityStatus: quality }, { type: "STATUS_CHANGE", refType: "QUALITY", notes: `Quality ${c.qualityStatus} → ${quality}: ${note}`, userId });
    await audit(tx, { userId, action: "coil.quality", entityType: "InventoryCoil", entityId: c.id, before: { quality: c.qualityStatus, status: c.status }, after: { quality, status }, summary: `${c.coilNo} quality → ${quality}` });
  });
}

export async function moveCoilLocation(coilId: string, locationId: string | null, userId: string) {
  return stockTx(async (tx) => {
    const c = (await lockCoils(tx, [coilId])).get(coilId)!;
    assert(!TERMINAL_STATUSES.includes(c.status) && c.status !== "IN_TRANSIT", `Coil ${c.coilNo} is ${c.status}.`);
    if (locationId) {
      const l = await tx.location.findUniqueOrThrow({ where: { id: locationId } });
      assert(l.warehouseId === c.warehouseId, "Use a stock transfer to move a coil to another warehouse.");
    }
    if (c.locationId === locationId) return;
    await changeCoil(tx, c, { locationId }, { type: "LOCATION_CHANGE", refType: "LOCATION", notes: "Moved within warehouse", userId });
  });
}

export const coilDetailsSchema = z.object({
  grade: optStr,
  thicknessMm: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().positive().optional()),
  widthMm: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().positive().optional()),
  lengthMm: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().positive().optional()),
  coating: optStr,
  surfaceFinish: optStr,
  supplierCoilNo: optStr,
  heatNo: optStr,
  batchNo: optStr,
  lotNo: optStr,
  costPerKg: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).optional()),
  remarks: optStr,
});

/** Edits descriptive coil data (never weights — those require an adjustment). Fully audited. */
export async function updateCoilDetails(coilId: string, input: unknown, userId: string) {
  const d = coilDetailsSchema.parse(input);
  return db.$transaction(async (tx) => {
    const before = await tx.inventoryCoil.findUniqueOrThrow({ where: { id: coilId } });
    const after = await tx.inventoryCoil.update({ where: { id: coilId }, data: { ...d, version: { increment: 1 } } });
    const changed = Object.fromEntries(Object.keys(d).filter((k) => String((before as Record<string, unknown>)[k] ?? "") !== String((after as Record<string, unknown>)[k] ?? "")).map((k) => [k, [(before as Record<string, unknown>)[k], (after as Record<string, unknown>)[k]]]));
    if (Object.keys(changed).length) {
      await audit(tx, { userId, action: "coil.update", entityType: "InventoryCoil", entityId: coilId, before: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v[0]])), after: Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v[1]])), summary: `Edited ${before.coilNo}: ${Object.keys(changed).join(", ")}` });
    }
    return after;
  });
}

export { availableKg, isSellable };
