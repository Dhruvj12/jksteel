import { z } from "zod";
import { Prisma, type POStatus } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { D } from "./inventory-core";

const dec = z.coerce.number();
const optDec = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().optional());
const optStr = z.preprocess((v) => (v === "" ? undefined : v), z.string().trim().optional());

export const poItemSchema = z.object({
  productId: z.string().min(1, "Product is required"),
  grade: optStr,
  thicknessMm: optDec,
  widthMm: optDec,
  lengthMm: optDec,
  coating: optStr,
  quantityCoils: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().positive().optional()),
  orderedWeightKg: dec.positive("Ordered weight must be greater than 0"),
  ratePerKg: optDec,
  tolerancePct: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).max(50).optional()),
  remarks: optStr,
});

export const poSchema = z.object({
  supplierId: z.string().min(1, "Supplier is required"),
  orderDate: z.coerce.date().optional(),
  expectedDate: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.date().optional()),
  warehouseId: optStr,
  supplierRef: optStr,
  remarks: optStr,
  items: z.array(poItemSchema).min(1, "Add at least one item"),
});
export type POInput = z.infer<typeof poSchema>;

export async function savePurchaseOrder(input: unknown, userId: string, poId?: string) {
  const data = poSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (poId) {
      const existing = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: poId } });
      assert(["DRAFT", "PENDING_APPROVAL"].includes(existing.status), "Only draft or pending purchase orders can be edited.");
      await tx.purchaseOrderItem.deleteMany({ where: { purchaseOrderId: poId } });
      const po = await tx.purchaseOrder.update({
        where: { id: poId },
        data: { ...headerData(data), items: { create: data.items.map(itemData) } },
      });
      await audit(tx, { userId, action: "po.update", entityType: "PurchaseOrder", entityId: po.id, summary: `Updated ${po.poNo}` });
      return po;
    }
    const poNo = await nextNumber(tx, "PO");
    const po = await tx.purchaseOrder.create({
      data: { poNo, ...headerData(data), createdById: userId, items: { create: data.items.map(itemData) } },
    });
    await audit(tx, { userId, action: "po.create", entityType: "PurchaseOrder", entityId: po.id, summary: `Created ${poNo}` });
    return po;
  });
}

function headerData(d: POInput) {
  return {
    supplierId: d.supplierId,
    orderDate: d.orderDate ?? new Date(),
    expectedDate: d.expectedDate ?? null,
    warehouseId: d.warehouseId ?? null,
    supplierRef: d.supplierRef ?? null,
    remarks: d.remarks ?? null,
  };
}
function itemData(i: z.infer<typeof poItemSchema>) {
  return {
    productId: i.productId,
    grade: i.grade ?? null,
    thicknessMm: i.thicknessMm ?? null,
    widthMm: i.widthMm ?? null,
    lengthMm: i.lengthMm ?? null,
    coating: i.coating ?? null,
    quantityCoils: i.quantityCoils ?? null,
    orderedWeightKg: i.orderedWeightKg,
    ratePerKg: i.ratePerKg ?? null,
    tolerancePct: i.tolerancePct ?? 5,
    remarks: i.remarks ?? null,
  };
}

const PO_TRANSITIONS: Record<string, POStatus[]> = {
  submit: ["DRAFT"],
  approve: ["PENDING_APPROVAL", "DRAFT"],
  order: ["APPROVED"],
  cancel: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "ORDERED"],
};

export async function transitionPurchaseOrder(poId: string, action: "submit" | "approve" | "order" | "cancel", userId: string, note?: string) {
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "PurchaseOrder" WHERE id = ${poId} FOR UPDATE`;
    const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: poId }, include: { items: true } });
    if (!PO_TRANSITIONS[action].includes(po.status)) throw new AppError(`Cannot ${action} a purchase order in status ${po.status}.`, "INVALID_STATE");
    if (action === "cancel") {
      const received = po.items.some((i) => D(i.receivedWeightKg).gt(0));
      assert(!received, "This purchase order has receipts and cannot be cancelled.");
    }
    const next: POStatus = { submit: "PENDING_APPROVAL", approve: "APPROVED", order: "ORDERED", cancel: "CANCELLED" }[action] as POStatus;
    const updated = await tx.purchaseOrder.update({
      where: { id: poId },
      data: { status: next, ...(action === "approve" ? { approvedById: userId, approvedAt: new Date() } : {}) },
    });
    await audit(tx, { userId, action: `po.${action}`, entityType: "PurchaseOrder", entityId: poId, summary: `${po.poNo}: ${po.status} → ${next}${note ? ` (${note})` : ""}` });
    return updated;
  });
}

/** Recomputes PO status from item receipts. Only marks RECEIVED when every line is within tolerance. */
export async function recomputePurchaseOrderStatus(tx: Tx, poId: string) {
  const po = await tx.purchaseOrder.findUniqueOrThrow({ where: { id: poId }, include: { items: true } });
  if (po.status === "CANCELLED") return po.status;
  const anyReceived = po.items.some((i) => D(i.receivedWeightKg).gt(0));
  const allComplete = po.items.every((i) => {
    const threshold = D(i.orderedWeightKg).mul(D(100).minus(D(i.tolerancePct))).div(100);
    return D(i.receivedWeightKg).gte(threshold);
  });
  let status: POStatus = po.status;
  if (allComplete) status = "RECEIVED";
  else if (anyReceived) status = "PARTIALLY_RECEIVED";
  if (status !== po.status) await tx.purchaseOrder.update({ where: { id: poId }, data: { status } });
  return status;
}

export function poItemPending(i: { orderedWeightKg: Prisma.Decimal; receivedWeightKg: Prisma.Decimal }) {
  const p = D(i.orderedWeightKg).minus(D(i.receivedWeightKg));
  return p.isNegative() ? D(0) : p;
}
