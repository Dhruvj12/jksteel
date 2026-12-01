import "server-only";
import { Prisma, type EWayBillStatus } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { storeDocument, readDocument } from "../storage";
import { getSettings } from "../services/settings";
import { confirmDispatch } from "../services/dispatch";
import { compareSpec } from "../services/sales";
import { D } from "../services/inventory-core";
import { extractEwayBill } from "./extract";
import { isValidGstin, normDocNo, normVehicle, specFromDescription, unitToKgFactor, type ExtractedEwb } from "./parse";

export type Issue = { code: string; severity: "error" | "warning" | "info"; message: string };

// ---------------------------------------------------------------------------
// Upload + extraction
// ---------------------------------------------------------------------------

export async function uploadEwayBill(file: { buffer: Buffer; name: string }, userId: string, attachTo?: { dispatchId?: string }) {
  const doc = await storeDocument({ buffer: file.buffer, fileName: file.name, docType: "EWAY_BILL", userId });
  const sameFile = await db.document.findFirst({ where: { sha256: doc.sha256, id: { not: doc.id }, docType: "EWAY_BILL" } });
  const ewb = await db.eWayBill.create({ data: { status: "UPLOADED", documentId: doc.id, uploadedById: userId } });
  await db.document.update({ where: { id: doc.id }, data: { entityType: "EWAY_BILL", entityId: ewb.id } });
  await db.auditLog.create({ data: { userId, action: "ewaybill.upload", entityType: "EWayBill", entityId: ewb.id, summary: `Uploaded ${doc.fileName}${sameFile ? " (identical file uploaded before)" : ""}` } });
  await runExtraction(ewb.id, userId);
  if (attachTo?.dispatchId) await linkDispatch(ewb.id, attachTo.dispatchId, userId);
  else await autoMatch(ewb.id, userId);
  return ewb.id;
}

export async function runExtraction(ewbId: string, userId: string) {
  const ewb = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId } });
  assert(ewb.status !== "CONFIRMED", "Confirmed E-Way Bills cannot be re-extracted.");
  const doc = ewb.documentId ? await db.document.findUnique({ where: { id: ewb.documentId } }) : null;
  assert(doc, "No document attached.");
  const settings = await getSettings();
  const buf = await readDocument(doc.storageKey);
  const r = await extractEwayBill(buf, doc.mimeType, { ai: settings.ewaybill.llmExtraction, ocr: settings.ewaybill.ocrEnabled });
  const values = Object.values(r.confidence).filter((v): v is number => typeof v === "number");
  const overall = values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
  await db.$transaction(async (tx) => {
    await tx.eWayBillItem.deleteMany({ where: { eWayBillId: ewbId } });
    await tx.eWayBill.update({
      where: { id: ewbId },
      data: {
        ...fieldsFromExtracted(r.data),
        status: r.failed ? "EXTRACTION_FAILED" : "PENDING_VERIFICATION",
        extractionMethod: r.method,
        extractionConfidence: Math.round(overall * 100),
        fieldConfidence: r.confidence as Prisma.InputJsonValue,
        extractedData: { ...r.data, notes: r.notes } as unknown as Prisma.InputJsonValue,
        rawText: r.rawText.slice(0, 50000),
        items: { create: r.data.items.map((it, i) => ({ lineNo: i + 1, hsnCode: it.hsnCode, description: it.description, quantity: it.quantity, unit: it.unit, taxableValue: it.taxableValue, taxRate: it.taxRate })) },
      },
    });
    await audit(tx, { userId, action: "ewaybill.extract", entityType: "EWayBill", entityId: ewbId, summary: `Extraction via ${r.method}: ${r.failed ? "failed" : `${Math.round(overall * 100)}% avg confidence`}` });
  });
}

function fieldsFromExtracted(d: ExtractedEwb) {
  return {
    ewbNo: d.ewbNo,
    ewbDate: d.ewbDate ? new Date(d.ewbDate) : null,
    validUntil: d.validUntil ? new Date(d.validUntil) : null,
    fromGstin: d.fromGstin,
    fromName: d.fromName,
    toGstin: d.toGstin,
    toName: d.toName,
    invoiceNo: d.invoiceNo,
    invoiceDate: d.invoiceDate ? new Date(d.invoiceDate) : null,
    challanNo: d.challanNo,
    transporterName: d.transporterName,
    transporterId: d.transporterId,
    vehicleNo: d.vehicleNo,
    totalValue: d.totalValue,
    totalQuantity: d.totalQuantity,
    quantityUnit: d.quantityUnit,
  };
}

// ---------------------------------------------------------------------------
// Manual correction
// ---------------------------------------------------------------------------

const optStr = z.preprocess((v) => (v === "" || v === null ? null : v), z.string().trim().nullable().optional());
const optDate = z.preprocess((v) => (v === "" || v === null ? null : v), z.coerce.date().nullable().optional());
const optNum = z.preprocess((v) => (v === "" || v === null ? null : v), z.coerce.number().nullable().optional());

export const ewbFieldsSchema = z.object({
  ewbNo: z.preprocess((v) => (typeof v === "string" ? v.replace(/\D/g, "") || null : v), z.string().regex(/^\d{12}$/, "E-Way Bill number must be 12 digits").nullable().optional()),
  ewbDate: optDate,
  validUntil: optDate,
  fromGstin: optStr,
  fromName: optStr,
  toGstin: optStr,
  toName: optStr,
  invoiceNo: optStr,
  invoiceDate: optDate,
  challanNo: optStr,
  transporterName: optStr,
  transporterId: optStr,
  vehicleNo: z.preprocess((v) => (typeof v === "string" ? normVehicle(v) : v), z.string().nullable().optional()),
  totalValue: optNum,
  totalQuantity: optNum,
  quantityUnit: optStr,
  items: z
    .array(z.object({ hsnCode: optStr, description: optStr, quantity: optNum, unit: optStr, taxableValue: optNum }))
    .optional(),
});

export async function updateEwayBillFields(ewbId: string, input: unknown, userId: string) {
  const d = ewbFieldsSchema.parse(input);
  const before = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId } });
  assert(!["CONFIRMED", "REJECTED"].includes(before.status), `E-Way Bill is ${before.status.toLowerCase()} and can no longer be edited.`);
  const { items, ...fields } = d;
  const manual = Object.keys(fields).filter((k) => String((before as Record<string, unknown>)[k] ?? "") !== String((fields as Record<string, unknown>)[k] ?? ""));
  await db.$transaction(async (tx) => {
    const fc = { ...((before.fieldConfidence as Record<string, number>) ?? {}) };
    for (const k of manual) fc[k] = 1; // user-verified
    await tx.eWayBill.update({
      where: { id: ewbId },
      data: {
        ...fields,
        toGstin: fields.toGstin?.toUpperCase(),
        fromGstin: fields.fromGstin?.toUpperCase(),
        fieldConfidence: fc,
        extractionMethod: before.extractionMethod && manual.length ? `${before.extractionMethod.replace(/\+manual$/, "")}+manual` : before.extractionMethod ?? "manual",
        status: before.status === "EXTRACTION_FAILED" || before.status === "UPLOADED" ? "PENDING_VERIFICATION" : before.status,
      },
    });
    if (items) {
      await tx.eWayBillItem.deleteMany({ where: { eWayBillId: ewbId } });
      await tx.eWayBillItem.createMany({ data: items.map((it, i) => ({ eWayBillId: ewbId, lineNo: i + 1, hsnCode: it.hsnCode ?? null, description: it.description ?? null, quantity: it.quantity ?? null, unit: it.unit ?? null, taxableValue: it.taxableValue ?? null })) });
      if (!fields.totalQuantity && items.length) {
        const units = new Set(items.map((i) => i.unit?.toUpperCase()).filter(Boolean));
        if (units.size === 1) await tx.eWayBill.update({ where: { id: ewbId }, data: { totalQuantity: items.reduce((s, i) => s + (i.quantity ?? 0), 0), quantityUnit: [...units][0] } });
      }
    }
    await audit(tx, { userId, action: "ewaybill.edit", entityType: "EWayBill", entityId: ewbId, summary: `Corrected fields: ${manual.join(", ") || "items"}`, before: Object.fromEntries(manual.map((k) => [k, (before as Record<string, unknown>)[k]])), after: Object.fromEntries(manual.map((k) => [k, (fields as Record<string, unknown>)[k]])) });
  });
  await revalidate(ewbId);
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

export type MatchCandidate = {
  dispatchId: string;
  dispatchNo: string;
  status: string;
  customerName: string;
  soNo: string | null;
  score: number;
  signals: { signal: string; matched: boolean; detail: string }[];
};

/** Scores open dispatches against the E-Way Bill using several independent signals. */
export async function findCandidates(ewbId: string): Promise<MatchCandidate[]> {
  const ewb = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId }, include: { items: true } });
  const settings = await getSettings();
  const dispatches = await db.dispatch.findMany({
    where: { status: { in: ["DRAFT", "READY"] }, ewayBillId: null },
    include: { customer: true, salesOrder: true, items: { include: { coil: { include: { product: true } } } } },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  const ewbKg = ewbQuantityKg(ewb.totalQuantity, ewb.quantityUnit);
  const out: MatchCandidate[] = [];
  for (const ds of dispatches) {
    const signals: MatchCandidate["signals"] = [];
    let score = 0;
    const add = (signal: string, matched: boolean, weight: number, detail: string) => {
      signals.push({ signal, matched, detail });
      if (matched) score += weight;
    };
    const custG = ds.salesOrder?.customerGstin ?? ds.customer.gstin;
    if (ewb.invoiceNo && ds.invoiceNo) add("Invoice", normDocNo(ewb.invoiceNo) === normDocNo(ds.invoiceNo), 35, `${ewb.invoiceNo} vs ${ds.invoiceNo}`);
    if (ewb.toGstin && custG) add("Recipient GSTIN", ewb.toGstin.toUpperCase() === custG.toUpperCase(), 25, `${ewb.toGstin} vs ${custG}`);
    if (ewb.vehicleNo && ds.vehicleNo) add("Vehicle", normVehicle(ewb.vehicleNo) === normVehicle(ds.vehicleNo), 12, `${ewb.vehicleNo} vs ${ds.vehicleNo}`);
    if (ewb.challanNo && ds.challanNo) add("Delivery challan", normDocNo(ewb.challanNo) === normDocNo(ds.challanNo), 10, `${ewb.challanNo} vs ${ds.challanNo}`);
    const dsKg = ds.items.reduce((s, i) => s + Number(i.actualWeightKg ?? i.plannedWeightKg), 0);
    if (ewbKg !== null && dsKg > 0) {
      const diff = Math.abs(ewbKg - dsKg) / dsKg * 100;
      add("Quantity", diff <= settings.ewaybill.weightTolerancePct, 13, `${ewbKg.toFixed(0)} kg vs ${dsKg.toFixed(0)} kg (${diff.toFixed(1)}%)`);
    }
    const dsHsn = new Set(ds.items.map((i) => i.coil.product.hsnCode).filter(Boolean));
    const ewbHsn = new Set(ewb.items.map((i) => i.hsnCode).filter(Boolean));
    if (dsHsn.size && ewbHsn.size) add("HSN", [...ewbHsn].some((h) => [...dsHsn].some((d) => d!.startsWith(h!.slice(0, 4)) || h!.startsWith(d!.slice(0, 4)))), 5, `${[...ewbHsn].join(",")} vs ${[...dsHsn].join(",")}`);
    if (score > 0) out.push({ dispatchId: ds.id, dispatchNo: ds.dispatchNo, status: ds.status, customerName: ds.customer.name, soNo: ds.salesOrder?.soNo ?? null, score, signals });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 10);
}

export function ewbQuantityKg(qty: Prisma.Decimal | number | null, unit: string | null): number | null {
  if (qty === null || qty === undefined) return null;
  const f = unitToKgFactor(unit);
  return f === null ? null : Number(qty) * f;
}

async function autoMatch(ewbId: string, userId: string) {
  const ewb = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId } });
  if (ewb.status === "EXTRACTION_FAILED") return;
  const c = await findCandidates(ewbId);
  // Only auto-link when two strong independent identifiers agree (invoice + GSTIN) and it is unambiguous.
  const strong = c.filter((x) => x.signals.some((s) => s.signal === "Invoice" && s.matched) && x.signals.some((s) => s.signal === "Recipient GSTIN" && s.matched));
  if (strong.length === 1) await linkDispatch(ewbId, strong[0].dispatchId, userId, true);
  else await revalidate(ewbId);
}

export async function linkDispatch(ewbId: string, dispatchId: string, userId: string, auto = false) {
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Dispatch" WHERE id = ${dispatchId} FOR UPDATE`;
    const ewb = await tx.eWayBill.findUniqueOrThrow({ where: { id: ewbId }, include: { dispatch: true } });
    assert(!["CONFIRMED", "REJECTED"].includes(ewb.status), `E-Way Bill is ${ewb.status.toLowerCase()}.`);
    const ds = await tx.dispatch.findUniqueOrThrow({ where: { id: dispatchId } });
    assert(ds.status === "DRAFT" || ds.status === "READY", `Dispatch ${ds.dispatchNo} is ${ds.status.toLowerCase()}.`);
    assert(!ds.ewayBillId || ds.ewayBillId === ewbId, `Dispatch ${ds.dispatchNo} already has another E-Way Bill attached. Unlink it first.`);
    if (ewb.dispatch && ewb.dispatch.id !== dispatchId) await tx.dispatch.update({ where: { id: ewb.dispatch.id }, data: { ewayBillId: null } });
    await tx.dispatch.update({ where: { id: dispatchId }, data: { ewayBillId: ewbId } });
    await tx.eWayBill.update({ where: { id: ewbId }, data: { salesOrderId: ds.salesOrderId } });
    await audit(tx, { userId, action: "ewaybill.link", entityType: "EWayBill", entityId: ewbId, summary: `${auto ? "Auto-matched" : "Linked"} to ${ds.dispatchNo}` });
  });
  await revalidate(ewbId);
}

export async function unlinkDispatch(ewbId: string, userId: string) {
  await db.$transaction(async (tx) => {
    const ewb = await tx.eWayBill.findUniqueOrThrow({ where: { id: ewbId }, include: { dispatch: true } });
    assert(ewb.status !== "CONFIRMED", "Confirmed E-Way Bills cannot be unlinked.");
    if (ewb.dispatch) await tx.dispatch.update({ where: { id: ewb.dispatch.id }, data: { ewayBillId: null } });
    await tx.eWayBill.update({ where: { id: ewbId }, data: { salesOrderId: null } });
    await audit(tx, { userId, action: "ewaybill.unlink", entityType: "EWayBill", entityId: ewbId, summary: `Unlinked from ${ewb.dispatch?.dispatchNo ?? "dispatch"}` });
  });
  await revalidate(ewbId);
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

export async function validateEwayBill(ewbId: string): Promise<{ issues: Issue[]; score: number }> {
  const settings = await getSettings();
  const s = settings.ewaybill;
  const ewb = await db.eWayBill.findUniqueOrThrow({
    where: { id: ewbId },
    include: {
      items: true,
      dispatch: {
        include: {
          customer: true,
          salesOrder: { include: { items: true } },
          items: { include: { coil: { include: { product: true } }, salesOrderItem: true } },
        },
      },
    },
  });
  const issues: Issue[] = [];
  const err = (code: string, message: string) => issues.push({ code, severity: s.blockOnMismatch ? "error" : "warning", message });
  const hard = (code: string, message: string) => issues.push({ code, severity: "error", message });
  const warn = (code: string, message: string) => issues.push({ code, severity: "warning", message });
  const info = (code: string, message: string) => issues.push({ code, severity: "info", message });

  // Extraction completeness
  if (!ewb.ewbNo) hard("INCOMPLETE_EXTRACTION", "E-Way Bill number is missing. Enter it from the document.");
  else if (!/^\d{12}$/.test(ewb.ewbNo)) hard("INVALID_EWB_NO", `E-Way Bill number "${ewb.ewbNo}" is not 12 digits.`);
  if (!ewb.toGstin) warn("INCOMPLETE_EXTRACTION", "Recipient GSTIN was not extracted.");
  else if (ewb.toGstin !== "URP" && !isValidGstin(ewb.toGstin)) warn("INVALID_GSTIN", `Recipient GSTIN ${ewb.toGstin} fails the GSTIN checksum. Check for misread characters.`);
  if (!ewb.invoiceNo && !ewb.challanNo) warn("INCOMPLETE_EXTRACTION", "Neither invoice nor challan number was extracted.");
  const fc = (ewb.fieldConfidence as Record<string, number>) ?? {};
  const low = Object.entries(fc).filter(([, v]) => v < 0.6).map(([k]) => k);
  if (low.length) warn("LOW_CONFIDENCE", `Low-confidence fields, please verify: ${low.join(", ")}.`);

  // Duplicate E-Way Bill
  if (ewb.ewbNo) {
    const others = await db.eWayBill.findMany({ where: { ewbNo: ewb.ewbNo, id: { not: ewb.id }, status: { not: "REJECTED" } }, include: { dispatch: true } });
    const confirmed = others.find((o) => o.status === "CONFIRMED");
    if (confirmed) hard("DUPLICATE_EWB", `E-Way Bill ${ewb.ewbNo} was already confirmed on dispatch ${confirmed.dispatch?.dispatchNo ?? ""}. It cannot be used again.`);
    else if (others.length) warn("DUPLICATE_UPLOAD", `This E-Way Bill number was uploaded ${others.length} other time(s). Reject the duplicates.`);
  }

  // Validity
  if (ewb.validUntil && ewb.validUntil < new Date()) hard("EXPIRED", `E-Way Bill validity expired on ${ewb.validUntil.toLocaleString("en-IN")}.`);
  if (settings.company.gstin && ewb.fromGstin && ewb.fromGstin.toUpperCase() !== settings.company.gstin.toUpperCase()) warn("FROM_GSTIN", `Supplier GSTIN ${ewb.fromGstin} is not the company GSTIN ${settings.company.gstin}.`);

  const ds = ewb.dispatch;
  let score = 0;
  if (!ds) {
    hard("NO_MATCH", "No dispatch is linked. Select the matching dispatch or create one from the sales order.");
  } else {
    let checks = 0, passed = 0;
    const check = (ok: boolean) => { checks++; if (ok) passed++; };
    if (ds.status === "CONFIRMED") hard("ALREADY_DISPATCHED", `Dispatch ${ds.dispatchNo} is already confirmed.`);
    if (ds.status === "CANCELLED") hard("DISPATCH_CANCELLED", `Dispatch ${ds.dispatchNo} is cancelled.`);
    const custG = ds.salesOrder?.customerGstin ?? ds.customer.gstin;
    if (ewb.toGstin && custG) {
      const ok = ewb.toGstin.toUpperCase() === custG.toUpperCase();
      check(ok);
      if (!ok) { if (s.requireGstinMatch) hard("GSTIN_MISMATCH", `Recipient GSTIN ${ewb.toGstin} does not match customer ${ds.customer.name} (${custG}).`); else warn("GSTIN_MISMATCH", `Recipient GSTIN ${ewb.toGstin} differs from customer GSTIN ${custG}.`); }
    } else if (!custG) warn("CUSTOMER_GSTIN_MISSING", `Customer ${ds.customer.name} has no GSTIN on record. Cannot verify the recipient.`);
    if (ewb.toName && ds.customer.name) {
      const a = ewb.toName.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const b = ds.customer.name.toUpperCase().replace(/[^A-Z0-9]/g, "");
      const ok = a.includes(b.slice(0, 8)) || b.includes(a.slice(0, 8));
      if (!ok) warn("CUSTOMER_NAME", `Recipient name "${ewb.toName}" looks different from "${ds.customer.name}".`);
    }
    if (ewb.invoiceNo) {
      if (ds.invoiceNo) {
        const ok = normDocNo(ewb.invoiceNo) === normDocNo(ds.invoiceNo);
        check(ok);
        if (!ok) err("INVOICE_MISMATCH", `Invoice ${ewb.invoiceNo} on the E-Way Bill does not match dispatch invoice ${ds.invoiceNo}.`);
      } else info("INVOICE_NOT_ON_DISPATCH", `Dispatch has no invoice number; ${ewb.invoiceNo} will be recorded on confirmation.`);
    }
    if (ewb.challanNo && ds.challanNo && normDocNo(ewb.challanNo) !== normDocNo(ds.challanNo)) warn("CHALLAN_MISMATCH", `Challan ${ewb.challanNo} differs from dispatch challan ${ds.challanNo}.`);
    if (ewb.vehicleNo && ds.vehicleNo) {
      const ok = normVehicle(ewb.vehicleNo) === normVehicle(ds.vehicleNo);
      check(ok);
      if (!ok) warn("VEHICLE_MISMATCH", `Vehicle ${ewb.vehicleNo} differs from dispatch vehicle ${ds.vehicleNo}. Update Part-B or the dispatch.`);
    }

    // Quantity / weight
    const dsKg = ds.items.reduce((sum, i) => sum + Number(i.actualWeightKg ?? i.plannedWeightKg), 0);
    const ewbKg = ewbQuantityKg(ewb.totalQuantity, ewb.quantityUnit);
    if (ewbKg === null) warn("QUANTITY_UNKNOWN", `E-Way Bill quantity${ewb.quantityUnit ? ` in ${ewb.quantityUnit}` : ""} could not be converted to kg. Verify the weight manually.`);
    else {
      const diffPct = dsKg > 0 ? (Math.abs(ewbKg - dsKg) / dsKg) * 100 : 100;
      const ok = diffPct <= s.weightTolerancePct;
      check(ok);
      if (!ok) err("QUANTITY_MISMATCH", `E-Way Bill quantity ${ewbKg.toLocaleString("en-IN")} kg vs dispatch ${dsKg.toLocaleString("en-IN")} kg (${diffPct.toFixed(2)}% difference, tolerance ${s.weightTolerancePct}%).`);
    }

    // Product / HSN / spec per item
    const dsHsn = new Set(ds.items.map((i) => i.coil.product.hsnCode?.slice(0, 4)).filter(Boolean) as string[]);
    for (const it of ewb.items) {
      if (it.hsnCode && dsHsn.size && !dsHsn.has(it.hsnCode.slice(0, 4))) warn("UNMATCHED_ITEM", `E-Way Bill line ${it.lineNo} (HSN ${it.hsnCode}) does not match any product HSN on the dispatch (${[...dsHsn].join(", ")}).`);
      const sp = specFromDescription(it.description);
      if (sp.thicknessMm !== undefined && !ds.items.some((d) => d.coil.thicknessMm && Math.abs(Number(d.coil.thicknessMm) - sp.thicknessMm!) <= s.thicknessTolMm)) warn("THICKNESS_MISMATCH", `Line ${it.lineNo} describes ${sp.thicknessMm} mm thickness; no dispatched coil matches.`);
      if (sp.widthMm !== undefined && !ds.items.some((d) => d.coil.widthMm && Math.abs(Number(d.coil.widthMm) - sp.widthMm!) <= s.widthTolMm)) warn("WIDTH_MISMATCH", `Line ${it.lineNo} describes ${sp.widthMm} mm width; no dispatched coil matches.`);
      if (sp.grade && !ds.items.some((d) => (d.coil.grade ?? "").toUpperCase().replace(/\s/g, "").includes(sp.grade!.replace(/\s/g, "")))) info("GRADE_TEXT", `Line ${it.lineNo} mentions "${sp.grade}". Confirm it matches the coil grade(s): ${[...new Set(ds.items.map((d) => d.coil.grade).filter(Boolean))].join(", ") || "n/a"}.`);
    }
    if (ewb.items.length === 0) warn("NO_ITEMS", "No goods lines were extracted. Add them so products can be verified.");

    // Inventory checks per coil
    for (const it of ds.items) {
      const c = it.coil;
      const w = Number(it.actualWeightKg ?? it.plannedWeightKg);
      if (c.status === "DISPATCHED" || c.status === "CONSUMED") hard("COIL_ALREADY_DISPATCHED", `Coil ${c.coilNo} is already ${c.status.toLowerCase()}.`);
      else if (!["AVAILABLE", "RESERVED", "PARTIALLY_CONSUMED"].includes(c.status) || c.qualityStatus !== "OK") hard("COIL_UNAVAILABLE", `Coil ${c.coilNo} is ${c.status}${c.qualityStatus !== "OK" ? ` / ${c.qualityStatus}` : ""}.`);
      if (w > Number(c.currentWeightKg) + 1e-6) hard("INSUFFICIENT_INVENTORY", `Coil ${c.coilNo}: ${w} kg to dispatch but only ${c.currentWeightKg} kg remaining.`);
      if (c.warehouseId !== ds.warehouseId) hard("WAREHOUSE_MISMATCH", `Coil ${c.coilNo} is not in the dispatch warehouse.`);
      if (it.salesOrderItem) {
        const mism = compareSpec(it.salesOrderItem, c, { thicknessMm: s.thicknessTolMm, widthMm: s.widthTolMm });
        for (const m of mism) err(`${m.field.toUpperCase()}_MISMATCH`, `Coil ${c.coilNo} ${m.field} ${m.actual} does not match the order line (${m.expected}).`);
      }
    }
    // Partial dispatch info
    if (ds.salesOrder) {
      const pending = ds.salesOrder.items.reduce((sum, i) => sum + Math.max(0, Number(i.orderedWeightKg) - Number(i.dispatchedWeightKg)), 0);
      if (dsKg < pending * 0.95) info("PARTIAL_DISPATCH", `Partial dispatch: ${dsKg.toLocaleString("en-IN")} kg of ${pending.toLocaleString("en-IN")} kg pending on ${ds.salesOrder.soNo}.`);
    }
    score = checks ? Math.round((passed / checks) * 100) : 0;
  }
  return { issues, score };
}

/** Recomputes validation issues + status (never deducts stock). */
export async function revalidate(ewbId: string) {
  const ewb = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId } });
  if (["CONFIRMED", "REJECTED"].includes(ewb.status)) return;
  if (ewb.status === "EXTRACTION_FAILED" && !ewb.ewbNo) {
    const { issues } = await validateEwayBill(ewbId);
    await db.eWayBill.update({ where: { id: ewbId }, data: { validationIssues: issues as unknown as Prisma.InputJsonValue } });
    return;
  }
  const { issues, score } = await validateEwayBill(ewbId);
  const errors = issues.filter((i) => i.severity === "error");
  const linked = await db.dispatch.findUnique({ where: { ewayBillId: ewbId } });
  let status: EWayBillStatus;
  if (issues.some((i) => i.code === "DUPLICATE_EWB")) status = "DUPLICATE";
  else if (!linked) status = "PENDING_VERIFICATION";
  else if (errors.length) status = "MISMATCHED";
  else status = "MATCHED";
  let duplicateOfId: string | null = null;
  if (ewb.ewbNo) {
    const first = await db.eWayBill.findFirst({ where: { ewbNo: ewb.ewbNo, id: { not: ewbId }, status: { not: "REJECTED" } }, orderBy: { createdAt: "asc" } });
    if (first && first.createdAt < ewb.createdAt) duplicateOfId = first.id;
  }
  await db.eWayBill.update({ where: { id: ewbId }, data: { status, matchScore: score, validationIssues: issues as unknown as Prisma.InputJsonValue, duplicateOfId } });
}

// ---------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------

/**
 * CONFIRM DISPATCH & DEDUCT STOCK from an E-Way Bill. Revalidates immediately before confirming,
 * copies verified document references onto the dispatch, then runs the transactional,
 * idempotent dispatch confirmation.
 */
export async function confirmFromEwayBill(ewbId: string, userId: string) {
  await revalidate(ewbId);
  const ewb = await db.eWayBill.findUniqueOrThrow({ where: { id: ewbId }, include: { dispatch: true } });
  if (ewb.status === "CONFIRMED") throw new AppError("This E-Way Bill has already been confirmed. Stock was not deducted again.", "ALREADY_CONFIRMED");
  const issues = (ewb.validationIssues as Issue[] | null) ?? [];
  const errors = issues.filter((i) => i.severity === "error");
  if (errors.length) throw new AppError(`Resolve ${errors.length} blocking issue(s) first: ${errors.map((e) => e.message).join(" ")}`, "VALIDATION");
  assert(ewb.status === "MATCHED" && ewb.dispatch, "E-Way Bill must be matched to a dispatch.");
  // Record verified document references on the dispatch (only fill gaps; mismatches were blocked above)
  await db.dispatch.update({
    where: { id: ewb.dispatch.id },
    data: {
      invoiceNo: ewb.dispatch.invoiceNo ?? ewb.invoiceNo,
      invoiceDate: ewb.dispatch.invoiceDate ?? ewb.invoiceDate,
      challanNo: ewb.dispatch.challanNo ?? ewb.challanNo,
      vehicleNo: ewb.dispatch.vehicleNo ?? ewb.vehicleNo,
      transporter: ewb.dispatch.transporter ?? ewb.transporterName,
    },
  });
  if (ewb.documentId) await db.document.update({ where: { id: ewb.documentId }, data: { title: `E-Way Bill ${ewb.ewbNo ?? ""}`.trim() } });
  const result = await confirmDispatch(ewb.dispatch.id, userId, { ewayBillId: ewbId });
  return result;
}

export async function rejectEwayBill(ewbId: string, reason: string, userId: string) {
  assert(reason.trim().length >= 3, "Give a reason for rejecting.");
  await db.$transaction(async (tx) => {
    const ewb = await tx.eWayBill.findUniqueOrThrow({ where: { id: ewbId }, include: { dispatch: true } });
    assert(ewb.status !== "CONFIRMED", "Confirmed E-Way Bills cannot be rejected.");
    if (ewb.dispatch) await tx.dispatch.update({ where: { id: ewb.dispatch.id }, data: { ewayBillId: null } });
    await tx.eWayBill.update({ where: { id: ewbId }, data: { status: "REJECTED", rejectedReason: reason, verifiedById: userId, verifiedAt: new Date() } });
    await audit(tx, { userId, action: "ewaybill.reject", entityType: "EWayBill", entityId: ewbId, summary: `Rejected: ${reason}` });
  });
}

export { D };
