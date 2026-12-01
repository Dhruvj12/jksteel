// Bulk import of opening stock and master data from CSV / Excel.
// Every import is validated in full first (dry run). Nothing is written unless every row passes.
import "server-only";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "../errors";
import { createAndConfirmGrn } from "./inward";
import { saveProduct } from "./catalog";
import { saveCustomer, saveSupplier } from "./parties";

export type ImportKind = "OPENING_STOCK" | "PRODUCTS" | "CUSTOMERS" | "SUPPLIERS";
export type RowError = { row: number; message: string };
export type ImportPreview = { kind: ImportKind; rows: number; errors: RowError[]; sample: Record<string, string>[]; summary: string };

export const TEMPLATES: Record<ImportKind, { columns: string[]; required: string[]; example: Record<string, string>; help: string }> = {
  OPENING_STOCK: {
    columns: ["warehouse_code", "product_sku", "coil_no", "grade", "thickness_mm", "width_mm", "length_mm", "coating", "weight_kg", "cost_per_kg", "location_code", "supplier_code", "supplier_coil_no", "heat_no", "received_date", "quality", "remarks"],
    required: ["warehouse_code", "product_sku", "weight_kg"],
    example: { warehouse_code: "TAL", product_sku: "JKP-00001", coil_no: "", grade: "DX51D", thickness_mm: "0.50", width_mm: "1250", length_mm: "", coating: "Z120", weight_kg: "8450", cost_per_kg: "68.50", location_code: "B1", supplier_code: "", supplier_coil_no: "", heat_no: "", received_date: "2026-03-31", quality: "OK", remarks: "" },
    help: "One row per physical coil / bundle. Leave coil_no empty to auto-generate. quality: OK, PENDING_INSPECTION, HOLD or REJECTED.",
  },
  PRODUCTS: {
    columns: ["sku", "name", "category_code", "subcategory_code", "form", "grade", "standard", "coating_weight", "thickness_mm", "width_mm", "length_mm", "hsn_code", "reorder_level_kg", "min_stock_kg", "standard_cost_per_kg", "description"],
    required: ["name", "category_code"],
    example: { sku: "", name: "GI Coil DX51D Z120 0.50×1250", category_code: "GI", subcategory_code: "", form: "COIL", grade: "DX51D", standard: "EN 10346", coating_weight: "Z120", thickness_mm: "0.50", width_mm: "1250", length_mm: "", hsn_code: "7210", reorder_level_kg: "20000", min_stock_kg: "10000", standard_cost_per_kg: "", description: "" },
    help: "Existing SKUs are updated; new SKUs (or blank) are created. Category codes are listed under Inventory → Categories.",
  },
  CUSTOMERS: {
    columns: ["code", "name", "gstin", "billing_address", "state", "contact_person", "phone", "email", "payment_terms", "notes"],
    required: ["name"],
    example: { code: "", name: "Example Engineering Pvt Ltd", gstin: "", billing_address: "Plot 12, MIDC, Pune", state: "Maharashtra", contact_person: "", phone: "", email: "", payment_terms: "30 days", notes: "" },
    help: "Existing codes are updated; blank codes are auto-generated.",
  },
  SUPPLIERS: {
    columns: ["code", "name", "gstin", "address", "city", "state", "country", "contact_person", "phone", "email", "payment_terms", "products_note"],
    required: ["name"],
    example: { code: "", name: "Example Steel Traders", gstin: "", address: "", city: "Mumbai", state: "Maharashtra", country: "India", contact_person: "", phone: "", email: "", payment_terms: "", products_note: "CR, GI" },
    help: "Existing codes are updated; blank codes are auto-generated.",
  },
};

const MAX_ROWS = 5000;

export function parseFile(buf: Buffer, fileName: string): Record<string, string>[] {
  const isXlsx = buf[0] === 0x50 && buf[1] === 0x4b;
  let rows: Record<string, unknown>[];
  if (isXlsx) {
    const wb = XLSX.read(buf, { type: "buffer", cellDates: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    rows = XLSX.utils.sheet_to_json(ws, { defval: "", raw: false, dateNF: "yyyy-mm-dd" });
  } else {
    if (!/\.(csv|txt)$/i.test(fileName)) throw new AppError("Upload a .csv or .xlsx file.", "VALIDATION");
    const r = Papa.parse<Record<string, string>>(buf.toString("utf8").replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy" });
    rows = r.data;
  }
  if (rows.length > MAX_ROWS) throw new AppError(`The file has ${rows.length} rows; import at most ${MAX_ROWS} per file.`, "VALIDATION");
  return rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.trim().toLowerCase().replace(/[\s\-]+/g, "_").replace(/[()]/g, ""), String(v ?? "").trim()])));
}

const numOk = (v: string) => v === "" || (isFinite(Number(v.replace(/,/g, ""))) && Number(v.replace(/,/g, "")) >= 0);
const numOf = (v: string) => (v === "" ? undefined : Number(v.replace(/,/g, "")));

type Plan = { errors: RowError[]; summary: string; commit: (userId: string) => Promise<string> };

async function planOpeningStock(rows: Record<string, string>[]): Promise<Plan> {
  const errors: RowError[] = [];
  const [whs, prods, locs, sups] = await Promise.all([
    db.warehouse.findMany(),
    db.product.findMany({ select: { id: true, sku: true, status: true } }),
    db.location.findMany({ select: { id: true, code: true, warehouseId: true } }),
    db.supplier.findMany({ select: { id: true, code: true } }),
  ]);
  const wh = new Map(whs.map((w) => [w.code.toUpperCase(), w]));
  const pr = new Map(prods.map((p) => [p.sku.toUpperCase(), p]));
  const sp = new Map(sups.map((s) => [s.code.toUpperCase(), s]));
  const seen = new Set<string>();
  const coilNos = rows.map((r) => r.coil_no).filter(Boolean);
  const existing = new Set((await db.inventoryCoil.findMany({ where: { coilNo: { in: coilNos } }, select: { coilNo: true } })).map((c) => c.coilNo));
  const groups = new Map<string, { warehouseId: string; items: Record<string, unknown>[] }>();
  rows.forEach((r, i) => {
    const row = i + 2;
    const e = (m: string) => errors.push({ row, message: m });
    const w = wh.get((r.warehouse_code ?? "").toUpperCase());
    if (!w) return e(`Unknown warehouse code "${r.warehouse_code}"`);
    if (!w.isActive) e(`Warehouse ${w.code} is inactive`);
    const p = pr.get((r.product_sku ?? "").toUpperCase());
    if (!p) return e(`Unknown product SKU "${r.product_sku}"`);
    if (!numOk(r.weight_kg ?? "") || !(numOf(r.weight_kg ?? "")! > 0)) e("weight_kg must be a number greater than 0");
    for (const k of ["thickness_mm", "width_mm", "length_mm", "cost_per_kg"]) if (!numOk(r[k] ?? "")) e(`${k} must be a number`);
    if (r.coil_no) {
      if (existing.has(r.coil_no)) e(`Coil ID ${r.coil_no} already exists`);
      if (seen.has(r.coil_no)) e(`Coil ID ${r.coil_no} appears twice in the file`);
      seen.add(r.coil_no);
    }
    let locationId: string | undefined;
    if (r.location_code) {
      const l = locs.find((x) => x.warehouseId === w.id && x.code.toUpperCase() === r.location_code.toUpperCase());
      if (!l) e(`Location ${r.location_code} not found in ${w.code}`);
      locationId = l?.id;
    }
    const q = (r.quality || "OK").toUpperCase().replace(/\s+/g, "_");
    if (!["OK", "PENDING_INSPECTION", "HOLD", "REJECTED"].includes(q)) e(`quality must be OK, PENDING_INSPECTION, HOLD or REJECTED`);
    if (r.received_date && isNaN(new Date(r.received_date).getTime())) e(`received_date "${r.received_date}" is not a date (use YYYY-MM-DD)`);
    if (r.supplier_code && !sp.get(r.supplier_code.toUpperCase())) e(`Unknown supplier code "${r.supplier_code}"`);
    const key = `${w.id}|${r.received_date || ""}|${r.supplier_code || ""}`;
    const g = groups.get(key) ?? { warehouseId: w.id, items: [] };
    g.items.push({
      productId: p.id, coilNo: r.coil_no || undefined, grade: r.grade || undefined, thicknessMm: numOf(r.thickness_mm ?? ""), widthMm: numOf(r.width_mm ?? ""), lengthMm: numOf(r.length_mm ?? ""),
      coating: r.coating || undefined, actualWeightKg: numOf(r.weight_kg ?? ""), costPerKg: numOf(r.cost_per_kg ?? ""), locationId, supplierCoilNo: r.supplier_coil_no || undefined, heatNo: r.heat_no || undefined,
      qualityStatus: q, remarks: r.remarks || undefined, _received: r.received_date || undefined, _supplier: r.supplier_code ? sp.get(r.supplier_code.toUpperCase())?.id : undefined,
    });
    groups.set(key, g);
  });
  const total = rows.reduce((s, r) => s + (numOf(r.weight_kg ?? "") ?? 0), 0);
  return {
    errors,
    summary: `${rows.length} coil(s), ${(total / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} MT into ${new Set([...groups.values()].map((g) => g.warehouseId)).size} warehouse(s) as ${groups.size} opening-stock GRN(s)`,
    commit: async (userId) => {
      const out: string[] = [];
      for (const g of groups.values()) {
        const first = g.items[0] as { _received?: string; _supplier?: string };
        const r = await createAndConfirmGrn({
          inwardType: "OPENING_STOCK",
          warehouseId: g.warehouseId,
          supplierId: first._supplier,
          receivedAt: first._received,
          remarks: "Imported opening stock",
          items: g.items.map(({ _received, _supplier, ...it }) => it),
        }, userId);
        out.push(`${r.grnNo} (${r.coilNos.length} coils)`);
      }
      return `Created ${out.join(", ")}`;
    },
  };
}

async function planProducts(rows: Record<string, string>[]): Promise<Plan> {
  const errors: RowError[] = [];
  const cats = await db.category.findMany();
  const byCode = new Map(cats.map((c) => [c.code.toUpperCase(), c]));
  const prods = new Map((await db.product.findMany({ select: { id: true, sku: true } })).map((p) => [p.sku.toUpperCase(), p.id]));
  const forms = ["COIL", "SLIT_COIL", "SHEET", "STRIP", "TAPE", "PLATE", "OTHER"];
  const payloads: { id?: string; data: Record<string, unknown> }[] = [];
  rows.forEach((r, i) => {
    const row = i + 2;
    const e = (m: string) => errors.push({ row, message: m });
    if (!r.name || r.name.length < 2) e("name is required");
    const cat = byCode.get((r.category_code ?? "").toUpperCase());
    if (!cat) return e(`Unknown category_code "${r.category_code}"`);
    const top = cat.parentId ? cats.find((c) => c.id === cat.parentId)! : cat;
    let sub = cat.parentId ? cat : undefined;
    if (r.subcategory_code) {
      sub = byCode.get(r.subcategory_code.toUpperCase());
      if (!sub || sub.parentId !== top.id) e(`subcategory_code "${r.subcategory_code}" is not under ${top.code}`);
    }
    const form = (r.form || "COIL").toUpperCase().replace(/\s+/g, "_");
    if (!forms.includes(form)) e(`form must be one of ${forms.join(", ")}`);
    for (const k of ["thickness_mm", "width_mm", "length_mm", "reorder_level_kg", "min_stock_kg", "standard_cost_per_kg"]) if (!numOk(r[k] ?? "")) e(`${k} must be a number`);
    if (r.hsn_code && !/^\d{4,8}$/.test(r.hsn_code)) e("hsn_code must be 4 to 8 digits");
    payloads.push({
      id: r.sku ? prods.get(r.sku.toUpperCase()) : undefined,
      data: {
        sku: r.sku || undefined, name: r.name, categoryId: top.id, subcategoryId: sub?.id, form, grade: r.grade, standard: r.standard, coatingWeight: r.coating_weight,
        thicknessMm: r.thickness_mm, widthMm: r.width_mm, lengthMm: r.length_mm, hsnCode: r.hsn_code || cat.hsnCode || undefined, reorderLevelKg: r.reorder_level_kg,
        minStockKg: r.min_stock_kg, standardCostPerKg: r.standard_cost_per_kg, description: r.description,
      },
    });
  });
  const updates = payloads.filter((p) => p.id).length;
  return {
    errors,
    summary: `${payloads.length - updates} new product(s), ${updates} update(s)`,
    commit: async (userId) => {
      for (const p of payloads) await saveProduct(p.data, userId, p.id);
      return `Imported ${payloads.length} product(s)`;
    },
  };
}

async function planParties(kind: "CUSTOMERS" | "SUPPLIERS", rows: Record<string, string>[]): Promise<Plan> {
  const errors: RowError[] = [];
  const existing = kind === "CUSTOMERS" ? await db.customer.findMany({ select: { id: true, code: true } }) : await db.supplier.findMany({ select: { id: true, code: true } });
  const byCode = new Map(existing.map((x) => [x.code.toUpperCase(), x.id]));
  const { customerSchema, supplierSchema } = await import("./parties");
  const payloads: { id?: string; data: Record<string, unknown> }[] = [];
  rows.forEach((r, i) => {
    const data = kind === "CUSTOMERS"
      ? { code: r.code, name: r.name, gstin: r.gstin, billingAddress: r.billing_address, state: r.state, contactPerson: r.contact_person, phone: r.phone, email: r.email, paymentTerms: r.payment_terms, notes: r.notes }
      : { code: r.code, name: r.name, gstin: r.gstin, address: r.address, city: r.city, state: r.state, country: r.country, contactPerson: r.contact_person, phone: r.phone, email: r.email, paymentTerms: r.payment_terms, productsNote: r.products_note };
    const res = (kind === "CUSTOMERS" ? customerSchema : supplierSchema).safeParse(data);
    if (!res.success) for (const iss of res.error.issues) errors.push({ row: i + 2, message: `${iss.path.join(".") || "row"}: ${iss.message}` });
    payloads.push({ id: r.code ? byCode.get(r.code.toUpperCase()) : undefined, data });
  });
  const gst = rows.map((r) => r.gstin?.toUpperCase()).filter(Boolean);
  const dupInFile = gst.filter((g, i) => gst.indexOf(g) !== i);
  for (const g of new Set(dupInFile)) errors.push({ row: 0, message: `GSTIN ${g} appears more than once in the file` });
  const updates = payloads.filter((p) => p.id).length;
  return {
    errors,
    summary: `${payloads.length - updates} new, ${updates} update(s)`,
    commit: async (userId) => {
      for (const p of payloads) await (kind === "CUSTOMERS" ? saveCustomer(p.data, userId, p.id) : saveSupplier(p.data, userId, p.id));
      return `Imported ${payloads.length} ${kind.toLowerCase()}`;
    },
  };
}

async function plan(kind: ImportKind, rows: Record<string, string>[]): Promise<Plan> {
  const t = TEMPLATES[kind];
  if (!t) throw new AppError("Unknown import type.", "VALIDATION");
  if (!rows.length) throw new AppError("The file has no data rows.", "VALIDATION");
  const missing = t.required.filter((c) => !(c in rows[0]));
  if (missing.length) throw new AppError(`Missing required column(s): ${missing.join(", ")}. Download the template for the expected headers.`, "VALIDATION");
  if (kind === "OPENING_STOCK") return planOpeningStock(rows);
  if (kind === "PRODUCTS") return planProducts(rows);
  return planParties(kind, rows);
}

export async function previewImport(kind: ImportKind, buf: Buffer, fileName: string): Promise<ImportPreview> {
  const rows = parseFile(buf, fileName);
  const p = await plan(kind, rows);
  return { kind, rows: rows.length, errors: p.errors.slice(0, 200), sample: rows.slice(0, 5), summary: p.summary };
}

export async function commitImport(kind: ImportKind, buf: Buffer, fileName: string, userId: string) {
  const rows = parseFile(buf, fileName);
  const p = await plan(kind, rows);
  const batch = { kind, fileName: fileName.slice(0, 200), rowCount: rows.length, createdById: userId };
  if (p.errors.length) {
    await db.importBatch.create({ data: { ...batch, okCount: 0, errorCount: p.errors.length, errors: p.errors.slice(0, 500) as unknown as Prisma.InputJsonValue } });
    throw new AppError(`${p.errors.length} row error(s). Nothing was imported. Fix the file and try again.`, "VALIDATION");
  }
  try {
    const message = await p.commit(userId);
    await db.importBatch.create({ data: { ...batch, okCount: rows.length, errorCount: 0 } });
    await db.auditLog.create({ data: { userId, action: "import.commit", entityType: "ImportBatch", summary: `${kind}: ${message} from ${fileName}` } });
    return message;
  } catch (e) {
    await db.importBatch.create({ data: { ...batch, okCount: 0, errorCount: 1, errors: [{ row: 0, message: e instanceof Error ? e.message : String(e) }] as unknown as Prisma.InputJsonValue } });
    throw e;
  }
}

export function templateCsv(kind: ImportKind) {
  const t = TEMPLATES[kind];
  return Papa.unparse({ fields: t.columns, data: [t.columns.map((c) => t.example[c] ?? "")] });
}
