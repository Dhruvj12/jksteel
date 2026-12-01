import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { resetDb, fixtures, inwardCoil, coil, n } from "./helpers";
import { savePurchaseOrder, transitionPurchaseOrder } from "@/server/services/purchasing";
import { saveGrnDraft, confirmGrn } from "@/server/services/inward";
import { saveSalesOrder, transitionSalesOrder, reserveStock, releaseReservation, modifyReservation } from "@/server/services/sales";
import { saveDispatch, confirmDispatch } from "@/server/services/dispatch";
import { createProcessingJob, startProcessingJob, completeProcessingJob, coilGenealogy } from "@/server/services/processing";
import { createTransfer, dispatchTransfer, receiveTransfer, requestAdjustment, decideAdjustment, receiveCustomerReturn, inspectReturn, setCoilQuality } from "@/server/services/stock-ops";
import { availableKg } from "@/server/services/inventory-core";
import { DEFAULT_ROLES } from "@/lib/permissions";

let f: Awaited<ReturnType<typeof fixtures>>;

beforeAll(async () => {
  await resetDb();
  f = await fixtures();
});

async function confirmedSO(weightKg: number, extraItem: Record<string, unknown> = {}) {
  const so = await saveSalesOrder({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ productId: f.product.id, grade: "DX51D", thicknessMm: 1, widthMm: 1250, orderedWeightKg: weightKg, ...extraItem }] }, f.userId);
  await transitionSalesOrder(so.id, "confirm", f.userId);
  return db.salesOrder.findUniqueOrThrow({ where: { id: so.id }, include: { items: true } });
}

/** Ledger invariant: the sum of a coil's movement quantities equals its current weight. */
async function ledgerBalance(coilId: string) {
  const ms = await db.stockMovement.findMany({ where: { coilId } });
  return ms.reduce((s, m) => s + n(m.quantityKg), 0);
}

describe("Inward", () => {
  it("creates a coil record with a generated Coil ID and an INWARD movement", async () => {
    const c = await inwardCoil(f, 4250);
    expect(c.coilNo).toMatch(/^JK-TAL-\d{6}$/);
    expect(n(c.originalWeightKg)).toBe(4250);
    expect(n(c.currentWeightKg)).toBe(4250);
    expect(c.status).toBe("AVAILABLE");
    const mv = await db.stockMovement.findMany({ where: { coilId: c.id } });
    expect(mv).toHaveLength(1);
    expect(mv[0].type).toBe("INWARD");
    expect(n(mv[0].beforeWeightKg)).toBe(0);
    expect(n(mv[0].afterWeightKg)).toBe(4250);
  });

  it("supports multiple coils per GRN, partial PO receipt and never double-confirms", async () => {
    const po = await savePurchaseOrder({ supplierId: f.supplier.id, warehouseId: f.tal.id, items: [{ productId: f.product.id, orderedWeightKg: 20000 }] }, f.userId);
    await transitionPurchaseOrder(po.id, "approve", f.userId);
    const poi = await db.purchaseOrderItem.findFirstOrThrow({ where: { purchaseOrderId: po.id } });
    const g = await saveGrnDraft({ supplierId: f.supplier.id, purchaseOrderId: po.id, warehouseId: f.tal.id, invoiceNo: "INV-1", items: [
      { purchaseOrderItemId: poi.id, productId: f.product.id, actualWeightKg: 5000 },
      { purchaseOrderItemId: poi.id, productId: f.product.id, actualWeightKg: 4800 },
    ] }, f.userId);
    const r = await confirmGrn(g.id, f.userId);
    expect(r.coilNos).toHaveLength(2);
    expect(new Set(r.coilNos).size).toBe(2);
    let p = await db.purchaseOrder.findUniqueOrThrow({ where: { id: po.id }, include: { items: true } });
    expect(p.status).toBe("PARTIALLY_RECEIVED");
    expect(n(p.items[0].receivedWeightKg)).toBe(9800);
    await expect(confirmGrn(g.id, f.userId)).rejects.toThrow(/already confirmed/);
    expect(await db.inventoryCoil.count({ where: { grnItem: { grnId: g.id } } })).toBe(2);
    // receive the rest (within 5% tolerance) -> RECEIVED
    const g2 = await saveGrnDraft({ supplierId: f.supplier.id, purchaseOrderId: po.id, warehouseId: f.tal.id, items: [{ purchaseOrderItemId: poi.id, productId: f.product.id, actualWeightKg: 9500 }] }, f.userId);
    await confirmGrn(g2.id, f.userId);
    p = await db.purchaseOrder.findUniqueOrThrow({ where: { id: po.id }, include: { items: true } });
    expect(p.status).toBe("RECEIVED");
  });

  it("rejects a manually entered duplicate Coil ID", async () => {
    const c = await inwardCoil(f, 1000);
    await expect(inwardCoil(f, 1000, { coilNo: c.coilNo })).rejects.toThrow(/already exists/);
  });

  it("puts quality-hold material on hold (not available for sale)", async () => {
    const c = await inwardCoil(f, 2000, { qualityStatus: "PENDING_INSPECTION" });
    expect(c.status).toBe("QUALITY_HOLD");
    expect(n(availableKg(c))).toBe(0);
    await setCoilQuality(c.id, "OK", "Passed inspection", f.userId);
    const after = await coil(c.id);
    expect(after.status).toBe("AVAILABLE");
    expect(n(availableKg(after))).toBe(2000);
  });
});

describe("Reservations", () => {
  it("reduce available stock without reducing physical stock and prevent over-allocation", async () => {
    const c = await inwardCoil(f, 5000);
    const so = await confirmedSO(3000);
    await reserveStock({ salesOrderId: so.id, salesOrderItemId: so.items[0].id, coilId: c.id, weightKg: 3000 }, f.userId);
    let k = await coil(c.id);
    expect(n(k.currentWeightKg)).toBe(5000);
    expect(n(k.reservedWeightKg)).toBe(3000);
    expect(n(availableKg(k))).toBe(2000);
    expect((await db.salesOrder.findUniqueOrThrow({ where: { id: so.id } })).status).toBe("ALLOCATED");

    const so2 = await confirmedSO(2500);
    await expect(reserveStock({ salesOrderId: so2.id, salesOrderItemId: so2.items[0].id, coilId: c.id, weightKg: 2500 }, f.userId)).rejects.toThrow(/Only 2000/);
    // double reservation of the same coil for the same order is blocked
    await expect(reserveStock({ salesOrderId: so.id, salesOrderItemId: so.items[0].id, coilId: c.id, weightKg: 100 }, f.userId)).rejects.toThrow(/already reserved/);
    // database constraint blocks over-reservation even if application code is bypassed
    await expect(db.inventoryCoil.update({ where: { id: c.id }, data: { reservedWeightKg: 6000 } })).rejects.toThrow(/coil_reserved_le_current/);

    const res = await db.stockReservation.findFirstOrThrow({ where: { coilId: c.id, status: "ACTIVE" } });
    await modifyReservation(res.id, 1000, f.userId);
    k = await coil(c.id);
    expect(n(k.reservedWeightKg)).toBe(1000);
    await releaseReservation(res.id, f.userId);
    k = await coil(c.id);
    expect(n(k.reservedWeightKg)).toBe(0);
    expect(k.status).toBe("AVAILABLE");
    expect(await ledgerBalance(c.id)).toBe(5000);
  });

  it("concurrent reservations cannot exceed available stock", async () => {
    const c = await inwardCoil(f, 3000);
    const orders = await Promise.all([confirmedSO(2000), confirmedSO(2000), confirmedSO(2000)]);
    const results = await Promise.allSettled(orders.map((o) => reserveStock({ salesOrderId: o.id, salesOrderItemId: o.items[0].id, coilId: c.id, weightKg: 2000 }, f.userId)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const k = await coil(c.id);
    expect(n(k.reservedWeightKg)).toBe(2000);
  });
});

describe("Dispatch", () => {
  it("partial dispatch deducts actual weight and leaves the correct balance", async () => {
    const c = await inwardCoil(f, 5000);
    const so = await confirmedSO(6000);
    await reserveStock({ salesOrderId: so.id, salesOrderItemId: so.items[0].id, coilId: c.id, weightKg: 5000 }, f.userId);
    const ds = await saveDispatch({ salesOrderId: so.id, customerId: f.customer.id, warehouseId: f.tal.id, vehicleNo: "MH 04 AB 1234", items: [{ coilId: c.id, salesOrderItemId: so.items[0].id, plannedWeightKg: 2000, actualWeightKg: 1985.5 }] }, f.userId);
    const r = await confirmDispatch(ds.id, f.userId);
    expect(r.totalKg).toBe(1985.5);
    const k = await coil(c.id);
    expect(n(k.currentWeightKg)).toBe(3014.5);
    expect(n(k.reservedWeightKg)).toBe(3014.5); // remaining reservation stays with the order
    expect(k.status).toBe("RESERVED");
    const soAfter = await db.salesOrder.findUniqueOrThrow({ where: { id: so.id }, include: { items: true } });
    expect(n(soAfter.items[0].dispatchedWeightKg)).toBe(1985.5);
    expect(soAfter.status).toBe("PARTIALLY_DISPATCHED");
    expect(await ledgerBalance(c.id)).toBeCloseTo(3014.5, 3);
  });

  it("is idempotent: confirming twice (or concurrently) never deducts twice", async () => {
    const c = await inwardCoil(f, 4000);
    const ds = await saveDispatch({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ coilId: c.id, plannedWeightKg: 1000 }] }, f.userId);
    const results = await Promise.allSettled([confirmDispatch(ds.id, f.userId), confirmDispatch(ds.id, f.userId), confirmDispatch(ds.id, f.userId)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(n((await coil(c.id)).currentWeightKg)).toBe(3000);
    await expect(confirmDispatch(ds.id, f.userId)).rejects.toThrow(/already been confirmed/);
    expect(await db.stockMovement.count({ where: { coilId: c.id, type: "OUTWARD" } })).toBe(1);
  });

  it("concurrent dispatches of the same coil cannot oversell", async () => {
    const c = await inwardCoil(f, 3000);
    const d1 = await saveDispatch({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ coilId: c.id, plannedWeightKg: 2000 }] }, f.userId);
    // second dispatch is drafted directly (bypassing the open-dispatch check) to simulate a race
    const d2 = await db.dispatch.create({ data: { dispatchNo: "RACE-2", customerId: f.customer.id, warehouseId: f.tal.id, items: { create: [{ coilId: c.id, plannedWeightKg: 2000 }] } } });
    const results = await Promise.allSettled([confirmDispatch(d1.id, f.userId), confirmDispatch(d2.id, f.userId)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const k = await coil(c.id);
    expect(n(k.currentWeightKg)).toBe(1000);
  });

  it("cannot dispatch stock reserved for another order", async () => {
    const c = await inwardCoil(f, 3000);
    const so = await confirmedSO(2500);
    await reserveStock({ salesOrderId: so.id, salesOrderItemId: so.items[0].id, coilId: c.id, weightKg: 2500 }, f.userId);
    const ds = await saveDispatch({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ coilId: c.id, plannedWeightKg: 1000 }] }, f.userId);
    await expect(confirmDispatch(ds.id, f.userId)).rejects.toThrow(/unreserved/);
    expect(n((await coil(c.id)).currentWeightKg)).toBe(3000);
  });

  it("full dispatch marks the coil DISPATCHED with zero balance", async () => {
    const c = await inwardCoil(f, 1500);
    const ds = await saveDispatch({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ coilId: c.id, plannedWeightKg: 1500 }] }, f.userId);
    await confirmDispatch(ds.id, f.userId);
    const k = await coil(c.id);
    expect(k.status).toBe("DISPATCHED");
    expect(n(k.currentWeightKg)).toBe(0);
  });
});

describe("Processing", () => {
  it("consumes the parent, creates linked child coils, records scrap and enforces mass balance", async () => {
    const parent = await inwardCoil(f, 5000);
    const job = await createProcessingJob({ processType: "SLITTING", warehouseId: f.tal.id, machine: "Slitter 1", inputs: [{ coilId: parent.id, plannedWeightKg: 5000 }] }, f.userId);
    await startProcessingJob(job.id, f.userId);
    expect((await coil(parent.id)).status).toBe("IN_PROCESSING");

    // outputs + scrap > consumed -> rejected
    await expect(completeProcessingJob(job.id, { inputs: [{ coilId: parent.id, consumedWeightKg: 4000 }], outputs: [{ widthMm: 600, weightKg: 2000 }, { widthMm: 600, weightKg: 2000 }], scrap: [{ scrapType: "EDGE_TRIM", weightKg: 50 }] }, f.userId)).rejects.toThrow(/Mass balance/);
    // unexplained loss above tolerance -> rejected
    await expect(completeProcessingJob(job.id, { inputs: [{ coilId: parent.id, consumedWeightKg: 4000 }], outputs: [{ widthMm: 600, weightKg: 3500 }], scrap: [] }, f.userId)).rejects.toThrow(/tolerance/);

    const r = await completeProcessingJob(job.id, {
      inputs: [{ coilId: parent.id, consumedWeightKg: 4000 }],
      outputs: [{ widthMm: 600, weightKg: 1960 }, { widthMm: 600, weightKg: 1960 }],
      scrap: [{ scrapType: "EDGE_TRIM", weightKg: 70 }],
    }, f.userId);
    expect(r.outputs).toEqual([`${parent.coilNo}-01`, `${parent.coilNo}-02`]);
    expect(r.lossKg).toBe(10);
    const p = await coil(parent.id);
    expect(n(p.currentWeightKg)).toBe(1000); // residual remains on parent
    expect(p.status).toBe("PARTIALLY_CONSUMED");
    const kids = await db.inventoryCoil.findMany({ where: { parentCoilId: parent.id } });
    expect(kids).toHaveLength(2);
    expect(kids.every((k) => k.supplierId === parent.supplierId && k.grade === parent.grade && n(k.widthMm) === 600)).toBe(true);
    // cost absorbs scrap + loss: 60 * 4000 / 3920
    expect(n(kids[0].costPerKg)).toBeCloseTo(61.22, 2);
    const scrap = await db.scrapRecord.aggregate({ where: { jobId: job.id }, _sum: { weightKg: true } });
    expect(n(scrap._sum.weightKg)).toBe(70);
    const g = await coilGenealogy(kids[0].id);
    expect(g.ancestors.map((a) => a.coilNo)).toEqual([parent.coilNo]);
    expect(g.descendants).toHaveLength(2);
    // mass balance: consumed = outputs + scrap + loss
    expect(1960 * 2 + 70 + 10).toBe(4000);
  });
});

describe("Transfers", () => {
  it("moves a coil between warehouses without counting it twice", async () => {
    const c = await inwardCoil(f, 2500);
    const t = await createTransfer({ fromWarehouseId: f.tal.id, toWarehouseId: f.mum.id, items: [{ coilId: c.id }] }, f.userId);
    await dispatchTransfer(t.id, f.userId);
    let k = await coil(c.id);
    expect(k.status).toBe("IN_TRANSIT");
    expect(k.warehouseId).toBe(f.tal.id);
    const inMum = await db.inventoryCoil.count({ where: { id: c.id, warehouseId: f.mum.id } });
    expect(inMum).toBe(0);
    await receiveTransfer(t.id, f.userId);
    k = await coil(c.id);
    expect(k.warehouseId).toBe(f.mum.id);
    expect(k.status).toBe("AVAILABLE");
    expect(n(k.currentWeightKg)).toBe(2500);
    // per-warehouse movement balance: TAL -2500 + 2500, MUM +2500
    const byWh = await db.stockMovement.groupBy({ by: ["warehouseId"], where: { coilId: c.id }, _sum: { quantityKg: true } });
    const m = Object.fromEntries(byWh.map((x) => [x.warehouseId, n(x._sum.quantityKg)]));
    expect(m[f.tal.id]).toBe(0);
    expect(m[f.mum.id]).toBe(2500);
    await expect(receiveTransfer(t.id, f.userId)).rejects.toThrow(/in transit/);
  });
});

describe("Adjustments, returns and audit", () => {
  it("adjustments require approval, record old/new values and are audited", async () => {
    const c = await inwardCoil(f, 3000);
    const a = await requestAdjustment({ coilId: c.id, reason: "WEIGHT_CORRECTION", reasonNote: "Weighbridge recheck", newWeightKg: 2950 }, f.userId, true);
    expect(n((await coil(c.id)).currentWeightKg)).toBe(3000); // not applied yet
    await decideAdjustment(a.id, "APPROVED", f.userId);
    expect(n((await coil(c.id)).currentWeightKg)).toBe(2950);
    const adj = await db.stockAdjustment.findUniqueOrThrow({ where: { id: a.id } });
    expect(n(adj.oldWeightKg)).toBe(3000);
    expect(n(adj.newWeightKg)).toBe(2950);
    expect(await db.auditLog.count({ where: { entityId: a.id, action: "adjustment.apply" } })).toBe(1);
    const mv = await db.stockMovement.findFirstOrThrow({ where: { coilId: c.id, type: "ADJUSTMENT" } });
    expect(n(mv.quantityKg)).toBe(-50);
    await expect(decideAdjustment(a.id, "APPROVED", f.userId)).rejects.toThrow(/already been approved/);
  });

  it("customer returns come back on hold, then inspection decides availability", async () => {
    const c = await inwardCoil(f, 2000);
    const ds = await saveDispatch({ customerId: f.customer.id, warehouseId: f.tal.id, items: [{ coilId: c.id, plannedWeightKg: 2000 }] }, f.userId);
    await confirmDispatch(ds.id, f.userId);
    await expect(receiveCustomerReturn({ customerId: f.customer.id, warehouseId: f.tal.id, reason: "Edge damage", items: [{ coilId: c.id, weightKg: 2500 }] }, f.userId)).rejects.toThrow(/exceeds/);
    const r = await receiveCustomerReturn({ customerId: f.customer.id, warehouseId: f.tal.id, reason: "Edge damage", items: [{ coilId: c.id, weightKg: 500 }] }, f.userId);
    let k = await coil(c.id);
    expect(k.status).toBe("RETURNED");
    expect(n(availableKg(k))).toBe(0);
    const items = await db.returnItem.findMany({ where: { returnId: r.id } });
    await inspectReturn(r.id, [{ itemId: items[0].id, condition: "GOOD" }], f.userId);
    k = await coil(c.id);
    expect(k.status).toBe("PARTIALLY_CONSUMED");
    expect(n(availableKg(k))).toBe(500);
  });

  it("the movement ledger and audit log are append-only", async () => {
    const m = await db.stockMovement.findFirstOrThrow();
    await expect(db.stockMovement.update({ where: { id: m.id }, data: { notes: "tamper" } })).rejects.toThrow(/append-only/);
    await expect(db.stockMovement.delete({ where: { id: m.id } })).rejects.toThrow(/append-only/);
    const a = await db.auditLog.findFirstOrThrow();
    await expect(db.auditLog.delete({ where: { id: a.id } })).rejects.toThrow(/append-only/);
  });

  it("every coil's ledger reconciles to its current weight", async () => {
    const coils = await db.inventoryCoil.findMany();
    for (const c of coils) expect(await ledgerBalance(c.id)).toBeCloseTo(n(c.currentWeightKg), 3);
  });
});

describe("Permissions", () => {
  it("default roles restrict sensitive operations", () => {
    const role = (name: string) => DEFAULT_ROLES.find((r) => r.name === name)!.permissions;
    expect(role("Viewer")).not.toContain("dispatch.confirm");
    expect(role("Viewer")).not.toContain("adjustments.approve");
    expect(role("Sales")).not.toContain("dispatch.confirm");
    expect(role("Dispatch")).toContain("dispatch.confirm");
    expect(role("Warehouse Manager")).not.toContain("adjustments.approve");
    expect(role("Super Admin")).toContain("admin.roles");
  });
});
