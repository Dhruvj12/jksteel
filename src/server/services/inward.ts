import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { allocateCoilNo, recordCoilCreated, statusForQuality, stockTx, D } from "./inventory-core";
import { recomputePurchaseOrderStatus } from "./purchasing";

const optDec = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().optional());
const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());
const optDate = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.coerce.date().optional());

export const grnItemSchema = z.object({
  purchaseOrderItemId: optStr,
  productId: z.string().min(1, "Product is required"),
  coilNo: optStr,
  supplierCoilNo: optStr,
  millId: optStr,
  heatNo: optStr,
  batchNo: optStr,
  grade: optStr,
  thicknessMm: optDec,
  widthMm: optDec,
  lengthMm: optDec,
  coating: optStr,
  pieces: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().positive().optional()),
  invoiceWeightKg: optDec,
  actualWeightKg: z.coerce.number().positive("Actual weight must be greater than 0"),
  costPerKg: optDec,
  locationId: optStr,
  qualityStatus: z.enum(["OK", "PENDING_INSPECTION", "HOLD", "REJECTED"]).default("OK"),
  remarks: optStr,
});

export const grnSchema = z.object({
  inwardType: z.enum(["PURCHASE_RECEIPT", "DIRECT_INWARD", "OPENING_STOCK", "CUSTOMER_RETURN", "TRANSFER_IN", "PROCESSED_RECEIPT", "JOB_WORK_RECEIPT", "OTHER"]).default("PURCHASE_RECEIPT"),
  supplierId: optStr,
  purchaseOrderId: optStr,
  warehouseId: z.string().min(1, "Warehouse is required"),
  receivedAt: optDate,
  invoiceNo: optStr,
  invoiceDate: optDate,
  challanNo: optStr,
  vehicleNo: optStr,
  transporter: optStr,
  ewayBillNo: optStr,
  remarks: optStr,
  items: z.array(grnItemSchema).min(1, "Add at least one coil / item"),
});
export type GRNInput = z.infer<typeof grnSchema>;

export async function saveGrnDraft(input: unknown, userId: string, grnId?: string) {
  const d = grnSchema.parse(input);
  if (d.inwardType === "PURCHASE_RECEIPT") assert(d.supplierId, "Supplier is required for a purchase receipt.");
  return db.$transaction(async (tx) => {
    if (d.purchaseOrderId) {
      const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: d.purchaseOrderId }, include: { items: true } });
      assert(["APPROVED", "ORDERED", "PARTIALLY_RECEIVED"].includes(po.status), `Purchase order ${po.poNo} is ${po.status}; only approved/ordered POs can be received.`);
      if (d.supplierId) assert(po.supplierId === d.supplierId, "The purchase order belongs to a different supplier.");
      for (const it of d.items) if (it.purchaseOrderItemId) assert(po.items.some((p) => p.id === it.purchaseOrderItemId), "A line references an item from another purchase order.");
    }
    const header = {
      inwardType: d.inwardType,
      supplierId: d.supplierId ?? null,
      purchaseOrderId: d.purchaseOrderId ?? null,
      warehouseId: d.warehouseId,
      receivedAt: d.receivedAt ?? new Date(),
      invoiceNo: d.invoiceNo ?? null,
      invoiceDate: d.invoiceDate ?? null,
      challanNo: d.challanNo ?? null,
      vehicleNo: d.vehicleNo ?? null,
      transporter: d.transporter ?? null,
      ewayBillNo: d.ewayBillNo ?? null,
      remarks: d.remarks ?? null,
    };
    const items = d.items.map((i) => ({ ...i, purchaseOrderItemId: i.purchaseOrderItemId ?? null }));
    if (grnId) {
      const g = await tx.gRN.findUniqueOrThrow({ where: { id: grnId } });
      assert(g.status === "DRAFT", "Only draft GRNs can be edited.");
      await tx.gRNItem.deleteMany({ where: { grnId } });
      const grn = await tx.gRN.update({ where: { id: grnId }, data: { ...header, items: { create: items } } });
      await audit(tx, { userId, action: "grn.update", entityType: "GRN", entityId: grn.id, summary: `Updated draft ${grn.grnNo}` });
      return grn;
    }
    const grnNo = await nextNumber(tx, "GRN");
    const grn = await tx.gRN.create({ data: { grnNo, ...header, createdById: userId, items: { create: items } } });
    await audit(tx, { userId, action: "grn.create", entityType: "GRN", entityId: grn.id, summary: `Created draft ${grnNo} with ${items.length} item(s)` });
    return grn;
  });
}

/**
 * Confirms a GRN: creates one InventoryCoil per item, records INWARD movements,
 * updates PO received quantities/status. All-or-nothing; safe against double confirmation.
 */
export async function confirmGrn(grnId: string, userId: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "GRN" WHERE id = ${grnId} FOR UPDATE`;
    const grn = await tx.gRN.findUniqueOrThrow({
      where: { id: grnId },
      include: { items: { include: { product: true } }, warehouse: true },
    });
    if (grn.status !== "DRAFT") throw new AppError(`GRN ${grn.grnNo} is already ${grn.status.toLowerCase()}.`, "INVALID_STATE");
    assert(grn.items.length > 0, "GRN has no items.");
    const isOpening = grn.inwardType === "OPENING_STOCK";

    const locIds = grn.items.map((i) => i.locationId).filter(Boolean) as string[];
    if (locIds.length) {
      const locs = await tx.location.findMany({ where: { id: { in: locIds } } });
      for (const l of locs) assert(l.warehouseId === grn.warehouseId, `Location ${l.code} does not belong to warehouse ${grn.warehouse.name}.`);
    }

    const created: string[] = [];
    for (const it of grn.items) {
      let coilNo = it.coilNo?.trim();
      if (coilNo) {
        const dup = await tx.inventoryCoil.findUnique({ where: { coilNo }, select: { id: true } });
        if (dup) throw new AppError(`Coil ID ${coilNo} already exists. Leave it blank to auto-generate.`, "DUPLICATE");
      } else {
        coilNo = await allocateCoilNo(tx, grn.warehouse.code, nextNumber);
      }
      const p = it.product;
      const status = statusForQuality(it.qualityStatus);
      let poId: string | null = grn.purchaseOrderId;
      if (it.purchaseOrderItemId) {
        const poi = await tx.purchaseOrderItem.update({
          where: { id: it.purchaseOrderItemId },
          data: { receivedWeightKg: { increment: it.actualWeightKg } },
        });
        poId = poi.purchaseOrderId;
      }
      const coil = await tx.inventoryCoil.create({
        data: {
          coilNo,
          productId: it.productId,
          grade: it.grade ?? p.grade,
          thicknessMm: it.thicknessMm ?? p.thicknessMm,
          widthMm: it.widthMm ?? p.widthMm,
          lengthMm: it.lengthMm ?? p.lengthMm,
          coating: it.coating ?? p.coatingWeight,
          surfaceFinish: p.surfaceFinish,
          innerDiameterMm: p.innerDiameterMm,
          outerDiameterMm: p.outerDiameterMm,
          pieces: it.pieces,
          originalWeightKg: it.actualWeightKg,
          currentWeightKg: it.actualWeightKg,
          status,
          qualityStatus: it.qualityStatus,
          warehouseId: grn.warehouseId,
          locationId: it.locationId,
          supplierId: grn.supplierId,
          millId: it.millId,
          purchaseOrderId: poId,
          grnItemId: it.id,
          supplierInvoiceNo: grn.invoiceNo,
          supplierCoilNo: it.supplierCoilNo,
          heatNo: it.heatNo,
          batchNo: it.batchNo,
          receivedAt: grn.receivedAt,
          costPerKg: it.costPerKg ?? p.standardCostPerKg,
          isOpeningStock: isOpening,
          isDemo: grn.isDemo,
          remarks: it.remarks,
        },
      });
      await tx.gRNItem.update({ where: { id: it.id }, data: { coilNo } });
      await recordCoilCreated(tx, coil, {
        type: isOpening ? "OPENING_STOCK" : "INWARD",
        refType: "GRN",
        refId: grn.id,
        refNo: grn.grnNo,
        documentRef: grn.invoiceNo ?? grn.challanNo ?? undefined,
        notes: isOpening ? "Opening stock entry" : `Received via ${grn.grnNo}`,
        userId,
      });
      created.push(coilNo);
    }

    if (grn.purchaseOrderId) await recomputePurchaseOrderStatus(tx, grn.purchaseOrderId);
    const poIds = await tx.purchaseOrderItem.findMany({
      where: { id: { in: grn.items.map((i) => i.purchaseOrderItemId).filter(Boolean) as string[] } },
      select: { purchaseOrderId: true },
    });
    for (const pid of new Set(poIds.map((p) => p.purchaseOrderId))) if (pid !== grn.purchaseOrderId) await recomputePurchaseOrderStatus(tx, pid);

    const total = grn.items.reduce((s, i) => s.plus(D(i.actualWeightKg)), D(0));
    await tx.gRN.update({ where: { id: grnId }, data: { status: "CONFIRMED", confirmedById: userId, confirmedAt: new Date() } });
    await audit(tx, {
      userId,
      action: "grn.confirm",
      entityType: "GRN",
      entityId: grnId,
      summary: `Confirmed ${grn.grnNo}: ${created.length} coil(s), ${total.toFixed(3)} kg into ${grn.warehouse.name}`,
      after: { coils: created },
    });
    return { grnNo: grn.grnNo, coilNos: created };
  });
}

export async function cancelGrnDraft(grnId: string, userId: string) {
  return db.$transaction(async (tx) => {
    const g = await tx.gRN.findUniqueOrThrow({ where: { id: grnId } });
    assert(g.status === "DRAFT", "Only draft GRNs can be cancelled. Confirmed GRNs must be reversed with stock adjustments or returns.");
    await tx.gRN.update({ where: { id: grnId }, data: { status: "CANCELLED" } });
    await audit(tx, { userId, action: "grn.cancel", entityType: "GRN", entityId: grnId, summary: `Cancelled draft ${g.grnNo}` });
  });
}

/** Convenience used by opening-stock entry and imports: create + confirm in one go. */
export async function createAndConfirmGrn(input: unknown, userId: string) {
  const g = await saveGrnDraft(input, userId);
  return confirmGrn(g.id, userId);
}
