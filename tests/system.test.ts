// Covers the company database, administration, imports and the full document lifecycle end to end.
// Leaves a realistic dataset in the TEST database so every page (incl. detail pages) can be smoke-rendered.
import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { resetDb, fixtures, n } from "./helpers";
import { isValidGstin } from "@/server/ewaybill/parse";
import { saveCustomer, saveSupplier, saveMill, saveWarehouse, saveLocation, saveCustomerAddress } from "@/server/services/parties";
import { createUser, updateUser, resetUserPassword, saveRole, deleteRole, updateSettings, updateNumbering, tempPassword } from "@/server/services/admin";
import { validatePasswordStrength } from "@/lib/auth";
import { previewImport, commitImport } from "@/server/services/imports";
import { getSettings } from "@/server/services/settings";
import { nextNumber } from "@/server/numbering";
import { savePurchaseOrder, transitionPurchaseOrder } from "@/server/services/purchasing";
import { saveGrnDraft, confirmGrn } from "@/server/services/inward";
import { saveSalesOrder, transitionSalesOrder, reserveStock } from "@/server/services/sales";
import { saveDispatch, confirmDispatch } from "@/server/services/dispatch";
import { createProcessingJob, startProcessingJob, completeProcessingJob } from "@/server/services/processing";
import { createTransfer, dispatchTransfer, receiveTransfer, requestAdjustment, decideAdjustment, receiveCustomerReturn, inspectReturn } from "@/server/services/stock-ops";
import { poItemsAsGrnRows, soReservationsAsDispatchRows } from "@/server/queries/docs";

let f: Awaited<ReturnType<typeof fixtures>>;

/** Builds a checksum-valid GSTIN from a 14-character body. */
function gstin(body14: string) {
  for (const c of "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ") if (isValidGstin(body14 + c)) return body14 + c;
  throw new Error("no checksum");
}

beforeAll(async () => {
  await resetDb();
  f = await fixtures();
});

describe("Company database", () => {
  it("rejects an invalid GSTIN with a clear message and accepts a valid one", async () => {
    const g = gstin("27AABCK1234M1Z");
    const bad = g.slice(0, 14) + (g[14] === "0" ? "1" : "0"); // one character off: checksum fails
    await expect(saveCustomer({ name: "Bad GST Ltd", gstin: bad }, f.userId)).rejects.toThrow(/GSTIN/);
    const c = await saveCustomer({ name: "Konkan Fabricators Pvt Ltd", gstin: g.toLowerCase(), state: "Maharashtra", billingAddress: "Plot 7, MIDC Taloja" }, f.userId);
    expect(c.gstin).toBe(g);
    expect(c.code).toMatch(/^CUS-\d{4}$/);
    await expect(saveCustomer({ name: "Duplicate GST", gstin: g }, f.userId)).rejects.toThrow(/already uses GSTIN/);
  });

  it("keeps exactly one default delivery address", async () => {
    const c = await db.customer.findFirstOrThrow({ where: { name: "Konkan Fabricators Pvt Ltd" } });
    await saveCustomerAddress(c.id, { label: "Plant 1", address: "Chakan", isDefault: true }, f.userId);
    await saveCustomerAddress(c.id, { label: "Plant 2", address: "Ranjangaon", isDefault: true }, f.userId);
    const defs = await db.customerAddress.findMany({ where: { customerId: c.id, isDefault: true } });
    expect(defs.map((d) => d.label)).toEqual(["Plant 2"]);
  });

  it("links suppliers to mills", async () => {
    const m = await saveMill({ name: "JSW Steel" }, f.userId);
    const s = await saveSupplier({ name: "Shree Metals", millIds: [m.id] }, f.userId);
    expect(await db.supplierMill.count({ where: { supplierId: s.id } })).toBe(1);
  });

  it("blocks changing a warehouse code once coils carry it, and validates locations", async () => {
    await db.inventoryCoil.create({ data: { coilNo: "JK-TAL-TEST01", productId: f.product.id, originalWeightKg: 1000, currentWeightKg: 1000, warehouseId: f.tal.id } });
    await expect(saveWarehouse({ code: "TLJ", name: f.tal.name, isActive: true }, f.userId, f.tal.id)).rejects.toThrow(/cannot be changed/);
    const bay = await saveLocation({ warehouseId: f.tal.id, code: "b9", name: "Bay 9", type: "BAY" }, f.userId);
    expect(bay.code).toBe("B9");
    await expect(saveLocation({ warehouseId: f.mum.id, parentId: bay.id, code: "R1", name: "Rack", type: "RACK" }, f.userId)).rejects.toThrow(/same warehouse/);
  });
});

describe("Administration", () => {
  it("creates users with a strong temporary password that must be changed", async () => {
    const role = await db.role.findFirstOrThrow({ where: { name: "Sales" } });
    const r = await createUser({ name: "Priya Sales", email: "PRIYA@jksteel.local", roleId: role.id }, f.userId);
    expect(validatePasswordStrength(r.tempPassword)).toBeNull();
    const u = await db.user.findUniqueOrThrow({ where: { id: r.id } });
    expect(u.email).toBe("priya@jksteel.local");
    expect(u.mustChangePassword).toBe(true);
    await expect(createUser({ name: "Again", email: "priya@jksteel.local", roleId: role.id }, f.userId)).rejects.toThrow(/already exists/);
    const before = u.sessionVersion;
    await resetUserPassword(u.id, f.userId);
    expect((await db.user.findUniqueOrThrow({ where: { id: u.id } })).sessionVersion).toBe(before + 1);
    expect(validatePasswordStrength(tempPassword())).toBeNull();
  });

  it("never lets the last Super Admin be demoted or deactivated", async () => {
    const viewer = await db.role.findFirstOrThrow({ where: { name: "Viewer" } });
    await expect(updateUser(f.userId, { name: f.admin.name, email: f.admin.email, roleId: viewer.id, isActive: true }, "someone-else")).rejects.toThrow(/Super Admin/);
  });

  it("saves custom roles, filters unknown permissions, and protects Super Admin", async () => {
    const r = await saveRole({ name: "Gate Keeper", permissions: ["inward.view", "inward.create", "not.a.permission"] }, f.userId);
    expect(r.permissions).toEqual(["inward.view", "inward.create"]);
    const sa = await db.role.findUniqueOrThrow({ where: { name: "Super Admin" } });
    await expect(saveRole({ name: "Super Admin", permissions: ["dashboard.view"] }, f.userId, sa.id)).rejects.toThrow(/every permission/);
    await deleteRole(r.id, f.userId);
  });

  it("validates and saves settings sections and numbering", async () => {
    await updateSettings("processing", { lossTolerancePct: "3" }, f.userId);
    expect((await getSettings()).processing.lossTolerancePct).toBe(3);
    await expect(updateSettings("company", { stateCode: "Maharashtra" }, f.userId)).rejects.toThrow();
    await updateNumbering("SO", { prefix: "JKSO-", padding: 4, yearly: false }, f.userId);
    const no = await db.$transaction((tx) => nextNumber(tx, "SO"));
    expect(no).toMatch(/^JKSO-\d{4}$/);
    await updateNumbering("SO", { prefix: "SO-", padding: 5, yearly: true }, f.userId);
  });
});

describe("Imports", () => {
  it("rejects a file with any bad row and imports nothing", async () => {
    const csv = `warehouse_code,product_sku,weight_kg,coil_no\nTAL,${f.product.sku},5000,IMP-001\nXXX,${f.product.sku},4000,IMP-002\nTAL,NOPE,abc,IMP-001\n`;
    const p = await previewImport("OPENING_STOCK", Buffer.from(csv), "stock.csv");
    expect(p.errors.map((e) => e.row)).toEqual(expect.arrayContaining([3, 4]));
    await expect(commitImport("OPENING_STOCK", Buffer.from(csv), "stock.csv", f.userId)).rejects.toThrow(/Nothing was imported/);
    expect(await db.inventoryCoil.count({ where: { coilNo: { startsWith: "IMP-" } } })).toBe(0);
  });

  it("imports valid opening stock as confirmed opening-stock coils", async () => {
    const csv = `warehouse_code,product_sku,weight_kg,coil_no,cost_per_kg,received_date\nTAL,${f.product.sku},5000,IMP-001,61.5,2026-03-31\nMUM,${f.product.sku},4200,IMP-002,,2026-03-31\n`;
    expect((await previewImport("OPENING_STOCK", Buffer.from(csv), "stock.csv")).errors).toEqual([]);
    await commitImport("OPENING_STOCK", Buffer.from(csv), "stock.csv", f.userId);
    const c = await db.inventoryCoil.findUniqueOrThrow({ where: { coilNo: "IMP-001" } });
    expect(c.isOpeningStock).toBe(true);
    expect(n(c.currentWeightKg)).toBe(5000);
  });

  it("imports customers and reports duplicate GSTINs in the file", async () => {
    const g = gstin("27AAFCS9876K1Z");
    const dup = `name,gstin\nA Ltd,${g}\nB Ltd,${g}\n`;
    expect((await previewImport("CUSTOMERS", Buffer.from(dup), "c.csv")).errors.some((e) => /more than once/.test(e.message))).toBe(true);
    await commitImport("CUSTOMERS", Buffer.from(`name,gstin,state\nSahyadri Engineering,${g},Maharashtra\n`), "c.csv", f.userId);
    expect(await db.customer.count({ where: { gstin: g } })).toBe(1);
  });
});

describe("Full document lifecycle (also seeds data for the page smoke test)", () => {
  it("runs PO → GRN → SO → reservation → dispatch → processing → transfer → adjustment → return", async () => {
    const loc = await db.location.findFirstOrThrow({ where: { warehouseId: f.tal.id, code: "B9" } });
    // Purchase order, approved and ordered
    const po = await savePurchaseOrder({ supplierId: f.supplier.id, warehouseId: f.tal.id, expectedDate: "2026-12-20", items: [{ productId: f.product.id, grade: "DX51D", thicknessMm: 1, widthMm: 1250, orderedWeightKg: 20000, ratePerKg: 62 }] }, f.userId);
    await transitionPurchaseOrder(po.id, "approve", f.userId);
    await transitionPurchaseOrder(po.id, "order", f.userId);
    // Receive part of it: rows pre-filled from the PO
    const rows = await poItemsAsGrnRows(po.id);
    expect(rows).toHaveLength(1);
    const grn = await saveGrnDraft({ inwardType: "PURCHASE_RECEIPT", supplierId: f.supplier.id, purchaseOrderId: po.id, warehouseId: f.tal.id, invoiceNo: "INV-7781", vehicleNo: "MH46AB1234",
      items: [{ ...rows[0], actualWeightKg: 8120, invoiceWeightKg: 8100, heatNo: "H778", locationId: loc.id }, { ...rows[0], actualWeightKg: 7980, invoiceWeightKg: 8000, heatNo: "H779" }] }, f.userId);
    const conf = await confirmGrn(grn.id, f.userId);
    expect(conf.coilNos).toHaveLength(2);
    expect((await db.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } })).status).toBe("PARTIALLY_RECEIVED");
    const [c1, c2] = await Promise.all(conf.coilNos.map((no) => db.inventoryCoil.findUniqueOrThrow({ where: { coilNo: no } })));

    // Sales order, reservation, dispatch from reservations
    const cust = await db.customer.findFirstOrThrow({ where: { name: "Konkan Fabricators Pvt Ltd" } });
    const so = await saveSalesOrder({ customerId: cust.id, warehouseId: f.tal.id, customerPoNo: "KF/PO/221", expectedDispatch: "2026-12-05", items: [{ productId: f.product.id, grade: "DX51D", thicknessMm: 1, widthMm: 1250, orderedWeightKg: 12000, ratePerKg: 71 }] }, f.userId);
    await transitionSalesOrder(so.id, "confirm", f.userId);
    const soItem = await db.salesOrderItem.findFirstOrThrow({ where: { salesOrderId: so.id } });
    await reserveStock({ salesOrderId: so.id, salesOrderItemId: soItem.id, coilId: c1.id, weightKg: 8120 }, f.userId);
    const dRows = await soReservationsAsDispatchRows(so.id);
    expect(dRows).toEqual([expect.objectContaining({ coilId: c1.id, plannedWeightKg: "8120" })]);
    const ds = await saveDispatch({ salesOrderId: so.id, customerId: cust.id, warehouseId: f.tal.id, vehicleNo: "mh 04 ab 1234", invoiceNo: "JK/26/1001", items: dRows.map((r) => ({ ...r, actualWeightKg: 8110 })) }, f.userId);
    expect(ds.vehicleNo).toBe("MH04AB1234");
    await confirmDispatch(ds.id, f.userId, { allowWithoutEwayBill: true });
    const after = await db.inventoryCoil.findUniqueOrThrow({ where: { id: c1.id } });
    expect(n(after.currentWeightKg)).toBeCloseTo(10, 3); // 8120 − 8110 left on the coil
    expect(n(after.reservedWeightKg)).toBeCloseTo(10, 3); // reserved 8120, dispatched 8110: 10 kg stays held for the open order
    expect((await db.salesOrder.findUniqueOrThrow({ where: { id: so.id } })).status).toBe("PARTIALLY_DISPATCHED");
    // A second open order + draft dispatch, so list pages have something awaiting confirmation
    const so2 = await saveSalesOrder({ customerId: cust.id, items: [{ productId: f.product.id, orderedWeightKg: 3000 }] }, f.userId);
    await transitionSalesOrder(so2.id, "confirm", f.userId);

    // Processing: slit c2
    const job = await createProcessingJob({ processType: "SLITTING", warehouseId: f.tal.id, machine: "Slitter 1", inputs: [{ coilId: c2.id, plannedWeightKg: 7980 }] }, f.userId);
    await startProcessingJob(job.id, f.userId);
    const done = await completeProcessingJob(job.id, {
      inputs: [{ coilId: c2.id, consumedWeightKg: 7980 }],
      outputs: [{ widthMm: 600, weightKg: 3900 }, { widthMm: 600, weightKg: 3890 }],
      scrap: [{ scrapType: "EDGE_TRIM", weightKg: 170 }],
    }, f.userId);
    expect(done.outputs).toHaveLength(2);
    expect(done.lossKg).toBeCloseTo(20, 3);

    // Transfer one output to Mumbai
    const child = await db.inventoryCoil.findUniqueOrThrow({ where: { coilNo: done.outputs[0] } });
    const tr = await createTransfer({ fromWarehouseId: f.tal.id, toWarehouseId: f.mum.id, vehicleNo: "MH43X9", items: [{ coilId: child.id }] }, f.userId);
    await dispatchTransfer(tr.id, f.userId);
    await receiveTransfer(tr.id, f.userId);
    expect((await db.inventoryCoil.findUniqueOrThrow({ where: { id: child.id } })).warehouseId).toBe(f.mum.id);

    // Adjustment awaiting approval, then approved
    const imp = await db.inventoryCoil.findUniqueOrThrow({ where: { coilNo: "IMP-001" } });
    const adj = await requestAdjustment({ coilId: imp.id, reason: "WEIGHT_CORRECTION", reasonNote: "Weighbridge recheck slip 4411", newWeightKg: 4985 }, f.userId, true);
    expect((await db.stockAdjustment.findUniqueOrThrow({ where: { id: adj.id } })).status).toBe("PENDING");
    await decideAdjustment(adj.id, "APPROVED", f.userId);
    expect(n((await db.inventoryCoil.findUniqueOrThrow({ where: { id: imp.id } })).currentWeightKg)).toBe(4985);
    await requestAdjustment({ coilId: imp.id, reason: "DAMAGED", reasonNote: "Edge damage while unloading", newWeightKg: 4900 }, f.userId, true);

    // Customer return of 10 kg… then inspection back to stock
    const ret = await receiveCustomerReturn({ customerId: cust.id, warehouseId: f.tal.id, reason: "Edge burr on outer wraps", items: [{ coilId: c1.id, weightKg: 100 }] }, f.userId);
    const retItem = await db.returnItem.findFirstOrThrow({ where: { returnId: ret.id } });
    await inspectReturn(ret.id, [{ itemId: retItem.id, condition: "GOOD" }], f.userId);
    const c1b = await db.inventoryCoil.findUniqueOrThrow({ where: { id: c1.id } });
    expect(n(c1b.currentWeightKg)).toBeCloseTo(110, 3);
    expect(c1b.qualityStatus).toBe("OK");
  });
});
