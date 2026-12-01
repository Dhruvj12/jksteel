import { NextResponse } from "next/server";
import Papa from "papaparse";
import * as XLSX from "xlsx";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { coilWhere, coilFilterFromParams } from "@/server/queries/inventory";
import { movementWhere } from "@/server/queries/movements";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";

const MAX = 50000;
type Row = Record<string, string | number | null>;

// CSV / Excel exports. Respects the same filters as the screen the user exported from.
export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!user.permissions.has("reports.export")) return NextResponse.json({ error: "You do not have permission to export." }, { status: 403 });
  const { kind } = await params;
  const url = new URL(req.url);
  const sp = Object.fromEntries(url.searchParams.entries());
  const format = sp.format === "csv" ? "csv" : "xlsx";
  const cost = user.permissions.has("inventory.cost");
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(String(v)));
  let rows: Row[] = [];
  let name = kind;

  if (kind === "coils") {
    const coils = await db.inventoryCoil.findMany({ where: coilWhere(coilFilterFromParams(sp)), include: { product: true, warehouse: true, location: true, supplier: true, mill: true }, orderBy: { coilNo: "asc" }, take: MAX });
    rows = coils.map((c) => ({
      "Coil ID": c.coilNo, Product: c.product.name, SKU: c.product.sku, Grade: c.grade, "Thickness (mm)": n(c.thicknessMm), "Width (mm)": n(c.widthMm), "Length (mm)": n(c.lengthMm), Coating: c.coating,
      "Original (kg)": n(c.originalWeightKg), "Remaining (kg)": n(c.currentWeightKg), "Reserved (kg)": n(c.reservedWeightKg), Status: c.status, Quality: c.qualityStatus,
      Warehouse: c.warehouse.name, Location: c.location?.code ?? null, Supplier: c.supplier?.name ?? null, Mill: c.mill?.name ?? null, "Heat no.": c.heatNo, "Supplier coil no.": c.supplierCoilNo,
      Received: c.receivedAt.toISOString().slice(0, 10), ...(cost ? { "Cost / kg": n(c.costPerKg), "Value (₹)": c.costPerKg ? Math.round(Number(c.currentWeightKg) * Number(c.costPerKg)) : null } : {}),
    }));
    name = "coil-registry";
  } else if (kind === "movements") {
    const ms = await db.stockMovement.findMany({ where: movementWhere(sp), include: { coil: { select: { coilNo: true } }, user: { select: { name: true } }, warehouse: { select: { name: true } } }, orderBy: { seq: "desc" }, take: MAX });
    rows = ms.map((m) => ({
      When: m.createdAt.toISOString().replace("T", " ").slice(0, 19), Movement: m.type, "Coil ID": m.coil?.coilNo ?? null, "Change (kg)": n(m.quantityKg), "Before (kg)": n(m.beforeWeightKg), "After (kg)": n(m.afterWeightKg),
      Reference: m.refNo, Document: m.documentRef, Warehouse: m.warehouse?.name ?? null, User: m.user?.name ?? null, Note: m.notes,
    }));
    name = "inventory-history";
  } else if (kind === "valuation") {
    if (!cost) return NextResponse.json({ error: "You do not have permission to view costs." }, { status: 403 });
    const coils = await db.inventoryCoil.findMany({ where: { status: { in: ON_HAND_STATUSES }, currentWeightKg: { gt: 0 } }, include: { product: { include: { category: true } }, warehouse: true }, orderBy: [{ warehouseId: "asc" }, { coilNo: "asc" }], take: MAX });
    rows = coils.map((c) => ({
      Warehouse: c.warehouse.name, Category: c.product.category.name, Product: c.product.name, "Coil ID": c.coilNo, Grade: c.grade, "Remaining (kg)": n(c.currentWeightKg),
      "Cost / kg": n(c.costPerKg ?? c.product.standardCostPerKg), "Value (₹)": Math.round(Number(c.currentWeightKg) * Number(c.costPerKg ?? c.product.standardCostPerKg ?? 0)), "Cost source": c.costPerKg ? "Coil" : c.product.standardCostPerKg ? "Standard cost" : "None",
    }));
    name = "stock-valuation";
  } else {
    return NextResponse.json({ error: "Unknown export." }, { status: 404 });
  }

  await db.auditLog.create({ data: { userId: user.id, action: "export", entityType: "Export", entityId: kind, summary: `Exported ${rows.length} row(s) of ${name} as ${format.toUpperCase()}` } });
  const stamp = new Date().toISOString().slice(0, 10);
  if (format === "csv") {
    return new NextResponse("﻿" + Papa.unparse(rows), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}-${stamp}.csv"` } });
  }
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = Object.keys(rows[0] ?? {}).map((k) => ({ wch: Math.max(10, Math.min(40, k.length + 4)) }));
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}-${stamp}.xlsx"` } });
}
