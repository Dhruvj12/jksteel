// Typeahead lookups for searchable dropdowns. Returns [{ value, label, sub, meta }].
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SELLABLE_STATUSES } from "@/server/services/inventory-core";

const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
const n = (v: unknown) => (v === null || v === undefined ? null : Number(String(v)));

export async function GET(req: Request, { params }: { params: Promise<{ kind: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json([], { status: 401 });
  const { kind } = await params;
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim().slice(0, 80);
  const has = (p: string) => user.permissions.has(p);

  switch (kind) {
    case "coils": {
      if (!has("inventory.view")) break;
      const where: Prisma.InventoryCoilWhereInput = {};
      if (sp.get("warehouseId")) where.warehouseId = sp.get("warehouseId")!;
      if (sp.get("productId")) where.productId = sp.get("productId")!;
      if (sp.get("sellable") === "1") { where.status = { in: SELLABLE_STATUSES }; where.qualityStatus = "OK"; }
      else if (sp.get("onhand") === "1") where.currentWeightKg = { gt: 0 };
      if (sp.get("dispatched") === "1") where.dispatchItems = { some: { dispatch: { status: "CONFIRMED", customerId: sp.get("customerId") ?? undefined } } };
      if (q) {
        const num = Number(q);
        where.OR = [{ coilNo: ci(q) }, { grade: ci(q) }, { supplierCoilNo: ci(q) }, { heatNo: ci(q) }, { product: { name: ci(q) } }, ...(isFinite(num) && q !== "" ? [{ widthMm: num }, { thicknessMm: num }] : [])];
      }
      const rows = await db.inventoryCoil.findMany({ where, include: { product: true, warehouse: true, location: true }, orderBy: { receivedAt: "asc" }, take: 40 });
      return NextResponse.json(
        rows.map((c) => {
          const avail = Math.max(0, n(c.currentWeightKg)! - n(c.reservedWeightKg)!);
          return {
            value: c.id,
            label: `${c.coilNo} · ${c.grade ?? c.product.name}`,
            sub: `${n(c.thicknessMm) ?? "–"} × ${n(c.widthMm) ?? "–"} mm · ${n(c.currentWeightKg)!.toLocaleString("en-IN")} kg (avail ${avail.toLocaleString("en-IN")}) · ${c.warehouse.code}${c.location ? `/${c.location.code}` : ""} · ${c.status.replace(/_/g, " ").toLowerCase()}`,
            meta: { coilNo: c.coilNo, productId: c.productId, productName: c.product.name, grade: c.grade, thicknessMm: n(c.thicknessMm), widthMm: n(c.widthMm), lengthMm: n(c.lengthMm), currentWeightKg: n(c.currentWeightKg), reservedWeightKg: n(c.reservedWeightKg), availableKg: avail, status: c.status, warehouseId: c.warehouseId, locationId: c.locationId, coating: c.coating },
          };
        }),
      );
    }
    case "products": {
      if (!has("products.view") && !has("inventory.view")) break;
      const rows = await db.product.findMany({
        where: { status: "ACTIVE", ...(q ? { OR: [{ name: ci(q) }, { sku: ci(q) }, { grade: ci(q) }] } : {}) },
        include: { category: true, subcategory: true },
        orderBy: { name: "asc" },
        take: 50,
      });
      return NextResponse.json(rows.map((p) => ({
        value: p.id,
        label: p.name,
        sub: `${p.sku} · ${p.subcategory?.name ?? p.category.name}${p.grade ? ` · ${p.grade}` : ""}${p.thicknessMm ? ` · ${n(p.thicknessMm)}×${n(p.widthMm) ?? "–"}` : ""}`,
        meta: { grade: p.grade, thicknessMm: n(p.thicknessMm), widthMm: n(p.widthMm), lengthMm: n(p.lengthMm), coating: p.coatingWeight, cost: n(p.standardCostPerKg), hsn: p.hsnCode, form: p.form },
      })));
    }
    case "customers": {
      if (!has("parties.view") && !has("sales.view")) break;
      const rows = await db.customer.findMany({ where: { status: "ACTIVE", ...(q ? { OR: [{ name: ci(q) }, { code: ci(q) }, { gstin: ci(q) }] } : {}) }, orderBy: { name: "asc" }, take: 40 });
      return NextResponse.json(rows.map((c) => ({ value: c.id, label: c.name, sub: [c.code, c.gstin].filter(Boolean).join(" · "), meta: { gstin: c.gstin, address: c.billingAddress } })));
    }
    case "suppliers": {
      if (!has("parties.view") && !has("purchase.view") && !has("inward.view")) break;
      const rows = await db.supplier.findMany({ where: { status: "ACTIVE", ...(q ? { OR: [{ name: ci(q) }, { code: ci(q) }, { gstin: ci(q) }] } : {}) }, orderBy: { name: "asc" }, take: 40 });
      return NextResponse.json(rows.map((c) => ({ value: c.id, label: c.name, sub: [c.code, c.gstin].filter(Boolean).join(" · ") })));
    }
    case "mills": {
      const rows = await db.mill.findMany({ where: { status: "ACTIVE", ...(q ? { OR: [{ name: ci(q) }, { code: ci(q) }] } : {}) }, orderBy: { name: "asc" }, take: 40 });
      return NextResponse.json(rows.map((c) => ({ value: c.id, label: c.name, sub: c.code })));
    }
    case "locations": {
      const rows = await db.location.findMany({ where: { isActive: true, warehouseId: sp.get("warehouseId") ?? undefined, ...(q ? { OR: [{ code: ci(q) }, { name: ci(q) }] } : {}) }, include: { warehouse: true }, orderBy: { code: "asc" }, take: 60 });
      return NextResponse.json(rows.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}`, sub: `${l.warehouse.name} · ${l.type.toLowerCase().replace("_", " ")}` })));
    }
    case "sales-orders": {
      if (!has("sales.view")) break;
      const open = sp.get("open") === "1";
      const rows = await db.salesOrder.findMany({
        where: { ...(open ? { status: { in: ["CONFIRMED", "PENDING_ALLOCATION", "PARTIALLY_ALLOCATED", "ALLOCATED", "PARTIALLY_DISPATCHED"] } } : {}), ...(q ? { OR: [{ soNo: ci(q) }, { customer: { name: ci(q) } }, { customerPoNo: ci(q) }] } : {}) },
        include: { customer: true },
        orderBy: { createdAt: "desc" },
        take: 40,
      });
      return NextResponse.json(rows.map((s) => ({ value: s.id, label: `${s.soNo} · ${s.customer.name}`, sub: s.status.replace(/_/g, " ").toLowerCase(), meta: { customerId: s.customerId, customerName: s.customer.name, warehouseId: s.warehouseId, deliveryAddress: s.deliveryAddress } })));
    }
    case "purchase-orders": {
      if (!has("purchase.view") && !has("inward.view")) break;
      const rows = await db.purchaseOrder.findMany({
        where: { status: { in: ["APPROVED", "ORDERED", "PARTIALLY_RECEIVED"] }, supplierId: sp.get("supplierId") ?? undefined, ...(q ? { OR: [{ poNo: ci(q) }, { supplier: { name: ci(q) } }] } : {}) },
        include: { supplier: true },
        orderBy: { createdAt: "desc" },
        take: 40,
      });
      return NextResponse.json(rows.map((s) => ({ value: s.id, label: `${s.poNo} · ${s.supplier.name}`, sub: s.status.replace(/_/g, " ").toLowerCase(), meta: { supplierId: s.supplierId, supplierName: s.supplier.name, warehouseId: s.warehouseId } })));
    }
  }
  return NextResponse.json([]);
}
