import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { listParams, type SP } from "@/components/list";
import { ON_HAND_STATUSES, SELLABLE_STATUSES } from "../services/inventory-core";

const n = (v: unknown) => (v === null || v === undefined ? 0 : Number(String(v)));
export const ON_HAND = ON_HAND_STATUSES;

export type CoilFilter = {
  warehouseId?: string;
  productId?: string;
  categoryId?: string;
  subcategoryId?: string;
  grade?: string;
  status?: string;
  supplierId?: string;
  thkMin?: number;
  thkMax?: number;
  widthMin?: number;
  widthMax?: number;
  from?: string;
  to?: string;
  q?: string;
  includeClosed?: boolean;
};

export function coilWhere(f: CoilFilter): Prisma.InventoryCoilWhereInput {
  const w: Prisma.InventoryCoilWhereInput = {};
  if (f.status) {
    if (f.status === "ON_HAND") w.status = { in: ON_HAND_STATUSES };
    else w.status = f.status as Prisma.EnumCoilStatusFilter["equals"];
  } else if (!f.includeClosed) w.status = { in: ON_HAND_STATUSES };
  if (f.warehouseId) w.warehouseId = f.warehouseId;
  if (f.productId) w.productId = f.productId;
  if (f.supplierId) w.supplierId = f.supplierId;
  if (f.grade) w.grade = { equals: f.grade, mode: "insensitive" };
  if (f.categoryId || f.subcategoryId) w.product = { categoryId: f.categoryId, subcategoryId: f.subcategoryId };
  if (f.thkMin !== undefined || f.thkMax !== undefined) w.thicknessMm = { gte: f.thkMin, lte: f.thkMax };
  if (f.widthMin !== undefined || f.widthMax !== undefined) w.widthMm = { gte: f.widthMin, lte: f.widthMax };
  if (f.from || f.to) w.receivedAt = { gte: f.from ? new Date(f.from) : undefined, lte: f.to ? new Date(`${f.to}T23:59:59`) : undefined };
  if (f.q) {
    const ci = { contains: f.q, mode: "insensitive" as const };
    w.OR = [{ coilNo: ci }, { supplierCoilNo: ci }, { heatNo: ci }, { batchNo: ci }, { grade: ci }, { product: { name: ci } }, { product: { sku: ci } }];
  }
  return w;
}

/** Totals by stock state for on-hand coils. */
export async function stockSummary(where: Prisma.InventoryCoilWhereInput = { status: { in: ON_HAND_STATUSES } }) {
  const rows = await db.inventoryCoil.groupBy({ by: ["status", "qualityStatus"], where, _sum: { currentWeightKg: true, reservedWeightKg: true }, _count: true });
  let total = 0, coils = 0, available = 0, reserved = 0, processing = 0, hold = 0, transit = 0;
  for (const r of rows) {
    const cur = n(r._sum.currentWeightKg);
    const res = n(r._sum.reservedWeightKg);
    total += cur;
    coils += r._count;
    if (SELLABLE_STATUSES.includes(r.status) && r.qualityStatus === "OK") { available += cur - res; reserved += res; }
    else if (r.status === "IN_PROCESSING") processing += cur;
    else if (r.status === "IN_TRANSIT") transit += cur;
    else hold += cur;
  }
  const valueRow = await db.$queryRaw<{ v: number | null; costed: bigint }[]>(Prisma.sql`
    SELECT SUM("currentWeightKg" * "costPerKg")::float AS v, COUNT(*) FILTER (WHERE "costPerKg" IS NOT NULL) AS costed
    FROM "InventoryCoil" WHERE status::text IN (${Prisma.join(ON_HAND_STATUSES)}) AND "currentWeightKg" > 0`);
  return { total, coils, available, reserved, processing, hold, transit, value: valueRow[0]?.v ?? 0, costedCoils: Number(valueRow[0]?.costed ?? 0) };
}

type Grouped = { key: string; label: string; kg: number; coils: number };

export async function stockBy(dim: "warehouse" | "category" | "grade" | "supplier" | "product" | "spec", where: Prisma.InventoryCoilWhereInput = { status: { in: ON_HAND_STATUSES } }, limit = 12): Promise<Grouped[]> {
  if (dim === "category") {
    const rows = await db.$queryRaw<{ id: string; name: string; kg: number; coils: bigint }[]>(Prisma.sql`
      SELECT c.id, c.name, SUM(i."currentWeightKg")::float AS kg, COUNT(*) AS coils
      FROM "InventoryCoil" i JOIN "Product" p ON p.id = i."productId" JOIN "Category" c ON c.id = p."categoryId"
      WHERE i.status::text IN (${Prisma.join(ON_HAND_STATUSES)}) AND i."currentWeightKg" > 0
      GROUP BY c.id, c.name ORDER BY kg DESC LIMIT ${limit}`);
    return rows.map((r) => ({ key: r.id, label: r.name, kg: r.kg, coils: Number(r.coils) }));
  }
  if (dim === "spec") {
    const rows = await db.$queryRaw<{ t: number | null; w: number | null; g: string | null; kg: number; coils: bigint }[]>(Prisma.sql`
      SELECT "thicknessMm"::float AS t, "widthMm"::float AS w, grade AS g, SUM("currentWeightKg")::float AS kg, COUNT(*) AS coils
      FROM "InventoryCoil" WHERE status::text IN (${Prisma.join(ON_HAND_STATUSES)}) AND "currentWeightKg" > 0
      GROUP BY 1, 2, 3 ORDER BY kg DESC LIMIT ${limit}`);
    return rows.map((r) => ({ key: `${r.t}|${r.w}|${r.g}`, label: `${r.g ?? "—"} · ${r.t ?? "–"} × ${r.w ?? "–"} mm`, kg: r.kg, coils: Number(r.coils) }));
  }
  const field = { warehouse: "warehouseId", grade: "grade", supplier: "supplierId", product: "productId" }[dim] as "warehouseId" | "grade" | "supplierId" | "productId";
  const rows = await db.inventoryCoil.groupBy({ by: [field], where: { ...where, currentWeightKg: { gt: 0 } }, _sum: { currentWeightKg: true }, _count: true, orderBy: { _sum: { currentWeightKg: "desc" } }, take: limit });
  const ids = rows.map((r) => r[field]).filter(Boolean) as string[];
  let names = new Map<string, string>();
  if (dim === "warehouse") names = new Map((await db.warehouse.findMany({ where: { id: { in: ids } } })).map((x) => [x.id, x.name]));
  if (dim === "supplier") names = new Map((await db.supplier.findMany({ where: { id: { in: ids } } })).map((x) => [x.id, x.name]));
  if (dim === "product") names = new Map((await db.product.findMany({ where: { id: { in: ids } } })).map((x) => [x.id, x.name]));
  return rows.map((r) => {
    const k = (r[field] as string | null) ?? "";
    return { key: k, label: dim === "grade" ? k || "Unspecified" : names.get(k) ?? "Unspecified", kg: n(r._sum.currentWeightKg), coils: r._count };
  });
}

export async function agingBuckets(buckets = [30, 60, 90, 180]) {
  const edges = [0, ...buckets];
  const rows = await db.$queryRaw<{ bucket: number; kg: number; coils: bigint; value: number | null }[]>(Prisma.sql`
    SELECT width_bucket(EXTRACT(EPOCH FROM (now() - "receivedAt")) / 86400, ARRAY[${Prisma.join(buckets)}]::float8[]) AS bucket,
           SUM("currentWeightKg")::float AS kg, COUNT(*) AS coils, SUM("currentWeightKg" * "costPerKg")::float AS value
    FROM "InventoryCoil" WHERE status::text IN (${Prisma.join(ON_HAND_STATUSES)}) AND "currentWeightKg" > 0
    GROUP BY 1 ORDER BY 1`);
  return edges.map((e, i) => {
    const r = rows.find((x) => Number(x.bucket) === i);
    const label = i < buckets.length ? `${e}–${buckets[i]} days` : `${e}+ days`;
    return { key: String(i), label, kg: r?.kg ?? 0, coils: Number(r?.coils ?? 0), value: r?.value ?? 0, minDays: e, maxDays: buckets[i] ?? null };
  });
}

/** Monthly inward vs outward weight for the last N months. */
export async function monthlyFlows(months = 6) {
  const rows = await db.$queryRaw<{ m: Date; inward: number; outward: number }[]>(Prisma.sql`
    SELECT date_trunc('month', "createdAt") AS m,
           SUM(CASE WHEN type IN ('INWARD','OPENING_STOCK','RETURN_IN') THEN "quantityKg" ELSE 0 END)::float AS inward,
           SUM(CASE WHEN type IN ('OUTWARD','RETURN_OUT') THEN -"quantityKg" ELSE 0 END)::float AS outward
    FROM "StockMovement" WHERE "createdAt" >= date_trunc('month', now()) - make_interval(months => ${months - 1}::int)
    GROUP BY 1 ORDER BY 1`);
  const out: { month: string; inward: number; outward: number }[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const r = rows.find((x) => x.m.getFullYear() === d.getFullYear() && x.m.getMonth() === d.getMonth());
    out.push({ month: d.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }), inward: Math.round(r?.inward ?? 0), outward: Math.round(r?.outward ?? 0) });
  }
  return out;
}

export async function todayFlows(warehouseId?: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const base = { createdAt: { gte: start }, ...(warehouseId ? { warehouseId } : {}) };
  const [inw, outw] = await Promise.all([
    db.stockMovement.aggregate({ where: { ...base, type: { in: ["INWARD", "OPENING_STOCK", "RETURN_IN"] } }, _sum: { quantityKg: true }, _count: true }),
    db.stockMovement.aggregate({ where: { ...base, type: { in: ["OUTWARD", "RETURN_OUT"] } }, _sum: { quantityKg: true }, _count: true }),
  ]);
  return { inwardKg: n(inw._sum.quantityKg), inwardCount: inw._count, outwardKg: -n(outw._sum.quantityKg), outwardCount: outw._count };
}

/** Products whose available stock is below their reorder / minimum level. */
export async function lowStock(limit = 20) {
  const rows = await db.$queryRaw<{ id: string; name: string; sku: string; avail: number; onhand: number; reorder: number | null; min: number | null }[]>(Prisma.sql`
    SELECT p.id, p.name, p.sku,
      COALESCE(SUM(CASE WHEN i.status::text IN (${Prisma.join(SELLABLE_STATUSES)}) AND i."qualityStatus" = 'OK' THEN i."currentWeightKg" - i."reservedWeightKg" ELSE 0 END), 0)::float AS avail,
      COALESCE(SUM(CASE WHEN i.status::text IN (${Prisma.join(ON_HAND_STATUSES)}) THEN i."currentWeightKg" ELSE 0 END), 0)::float AS onhand,
      p."reorderLevelKg"::float AS reorder, p."minStockKg"::float AS min
    FROM "Product" p LEFT JOIN "InventoryCoil" i ON i."productId" = p.id
    WHERE p.status = 'ACTIVE' AND (p."reorderLevelKg" IS NOT NULL OR p."minStockKg" IS NOT NULL)
    GROUP BY p.id
    HAVING COALESCE(SUM(CASE WHEN i.status::text IN (${Prisma.join(SELLABLE_STATUSES)}) AND i."qualityStatus" = 'OK' THEN i."currentWeightKg" - i."reservedWeightKg" ELSE 0 END), 0) < COALESCE(p."reorderLevelKg", p."minStockKg")
    ORDER BY avail ASC LIMIT ${limit}`);
  return rows.map((r) => ({ ...r, critical: r.min !== null && r.avail < r.min }));
}

export async function recentMovements(take = 10, where: Prisma.StockMovementWhereInput = {}) {
  return db.stockMovement.findMany({ where, orderBy: { seq: "desc" }, take, include: { coil: { select: { coilNo: true, id: true } }, user: { select: { name: true } }, warehouse: { select: { name: true, code: true } } } });
}

export const MOVEMENT_LABEL: Record<string, string> = {
  INWARD: "Inward", OPENING_STOCK: "Opening stock", OUTWARD: "Dispatched", RESERVATION: "Reserved", RESERVATION_RELEASE: "Reservation released",
  TRANSFER_OUT: "Transfer out", TRANSFER_IN: "Transfer in", PROCESSING_CONSUMPTION: "Processing consumption", PROCESSING_OUTPUT: "Processing output",
  RETURN_IN: "Return received", RETURN_OUT: "Returned to supplier", ADJUSTMENT: "Adjustment", SCRAP: "Scrap", STATUS_CHANGE: "Status change",
  LOCATION_CHANGE: "Location change", CORRECTION: "Correction",
};

/** Reads coil-list filters from URL search params (shared by lists, labels and exports). */
export function coilFilterFromParams(sp: SP): CoilFilter {
  const p = listParams(sp);
  return {
    q: p.q,
    warehouseId: p.get("warehouse"),
    productId: p.get("product"),
    categoryId: p.get("category"),
    subcategoryId: p.get("subcategory"),
    grade: p.get("grade"),
    status: p.get("status"),
    supplierId: p.get("supplier"),
    thkMin: p.num("tmin"),
    thkMax: p.num("tmax"),
    widthMin: p.num("wmin"),
    widthMax: p.num("wmax"),
    from: p.get("from"),
    to: p.get("to"),
  };
}

