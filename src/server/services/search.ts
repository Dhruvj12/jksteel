import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/auth";

export type SearchHit = { group: string; id: string; title: string; sub?: string; href: string; status?: string };

const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });

/** Grouped search across the company database; respects module permissions. */
export async function globalSearch(qRaw: string, user: CurrentUser): Promise<SearchHit[]> {
  const q = qRaw.trim();
  if (q.length < 2) return [];
  const p = (perm: string) => user.permissions.has(perm);
  const num = Number(q.replace(/[^\d.]/g, ""));
  const isNum = /^\d+(\.\d+)?$/.test(q) && isFinite(num);
  const tasks: Promise<SearchHit[]>[] = [];

  if (p("inventory.view")) {
    tasks.push(
      db.inventoryCoil
        .findMany({
          where: {
            OR: [
              { coilNo: ci(q) }, { supplierCoilNo: ci(q) }, { heatNo: ci(q) }, { batchNo: ci(q) }, { grade: ci(q) },
              { product: { name: ci(q) } }, { product: { sku: ci(q) } },
              ...(isNum ? [{ thicknessMm: num }, { widthMm: num }] : []),
            ],
          },
          include: { product: true, warehouse: true },
          orderBy: [{ status: "asc" }, { receivedAt: "desc" }],
          take: 8,
        })
        .then((r) => r.map((c) => ({ group: "Coils", id: c.id, title: c.coilNo, sub: `${c.product.name} · ${c.grade ?? ""} · ${Number(c.thicknessMm ?? 0)}×${Number(c.widthMm ?? 0)} · ${Number(c.currentWeightKg).toLocaleString("en-IN")} kg · ${c.warehouse.name}`, href: `/inventory/coils/${c.id}`, status: c.status }))),
    );
  }
  if (p("products.view")) {
    tasks.push(
      db.product
        .findMany({ where: { OR: [{ name: ci(q) }, { sku: ci(q) }, { grade: ci(q) }, { hsnCode: ci(q) }] }, include: { category: true }, take: 6 })
        .then((r) => r.map((x) => ({ group: "Products", id: x.id, title: x.name, sub: `${x.sku} · ${x.category.name}${x.grade ? ` · ${x.grade}` : ""}`, href: `/inventory/products/${x.id}`, status: x.status }))),
    );
  }
  if (p("sales.view")) {
    tasks.push(
      db.salesOrder
        .findMany({ where: { OR: [{ soNo: ci(q) }, { customerPoNo: ci(q) }, { customer: { name: ci(q) } }] }, include: { customer: true }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Sales orders", id: x.id, title: x.soNo, sub: x.customer.name, href: `/orders/sales/${x.id}`, status: x.status }))),
    );
  }
  if (p("purchase.view")) {
    tasks.push(
      db.purchaseOrder
        .findMany({ where: { OR: [{ poNo: ci(q) }, { supplierRef: ci(q) }, { supplier: { name: ci(q) } }] }, include: { supplier: true }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Purchase orders", id: x.id, title: x.poNo, sub: x.supplier.name, href: `/orders/purchase/${x.id}`, status: x.status }))),
    );
  }
  if (p("inward.view")) {
    tasks.push(
      db.gRN
        .findMany({ where: { OR: [{ grnNo: ci(q) }, { invoiceNo: ci(q) }, { challanNo: ci(q) }, { vehicleNo: ci(q) }] }, include: { supplier: true }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Goods receipts", id: x.id, title: x.grnNo, sub: [x.supplier?.name, x.invoiceNo && `Inv ${x.invoiceNo}`].filter(Boolean).join(" · "), href: `/operations/grn/${x.id}`, status: x.status }))),
    );
  }
  if (p("dispatch.view")) {
    tasks.push(
      db.dispatch
        .findMany({ where: { OR: [{ dispatchNo: ci(q) }, { invoiceNo: ci(q) }, { challanNo: ci(q) }, { vehicleNo: ci(q) }, { lrNo: ci(q) }] }, include: { customer: true }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Dispatches", id: x.id, title: x.dispatchNo, sub: [x.customer.name, x.invoiceNo && `Inv ${x.invoiceNo}`, x.vehicleNo].filter(Boolean).join(" · "), href: `/operations/dispatches/${x.id}`, status: x.status }))),
    );
  }
  if (p("ewaybill.view")) {
    tasks.push(
      db.eWayBill
        .findMany({ where: { OR: [{ ewbNo: ci(q.replace(/\s/g, "")) }, { invoiceNo: ci(q) }, { toName: ci(q) }, { toGstin: ci(q) }, { vehicleNo: ci(q.replace(/\s/g, "")) }] }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "E-Way Bills", id: x.id, title: x.ewbNo ? x.ewbNo.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3") : "Unread document", sub: [x.toName, x.invoiceNo && `Inv ${x.invoiceNo}`].filter(Boolean).join(" · "), href: `/operations/eway-bills/${x.id}`, status: x.status }))),
    );
  }
  if (p("parties.view")) {
    tasks.push(
      db.customer
        .findMany({ where: { OR: [{ name: ci(q) }, { code: ci(q) }, { gstin: ci(q) }, { contactPerson: ci(q) }] }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Customers", id: x.id, title: x.name, sub: [x.code, x.gstin].filter(Boolean).join(" · "), href: `/company/customers/${x.id}` }))),
      db.supplier
        .findMany({ where: { OR: [{ name: ci(q) }, { code: ci(q) }, { gstin: ci(q) }] }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Suppliers", id: x.id, title: x.name, sub: [x.code, x.gstin].filter(Boolean).join(" · "), href: `/company/suppliers/${x.id}` }))),
    );
  }
  if (p("documents.view")) {
    tasks.push(
      db.document
        .findMany({ where: { OR: [{ fileName: ci(q) }, { title: ci(q) }] }, orderBy: { createdAt: "desc" }, take: 5 })
        .then((r) => r.map((x) => ({ group: "Documents", id: x.id, title: x.title ?? x.fileName, sub: `${x.docType.replace(/_/g, " ").toLowerCase()} · ${x.fileName}`, href: `/api/documents/${x.id}?inline=1` }))),
    );
  }
  if (p("warehouses.manage") || p("inventory.view")) {
    tasks.push(
      db.warehouse
        .findMany({ where: { OR: [{ name: ci(q) }, { code: ci(q) }, { city: ci(q) }] }, take: 3 })
        .then((r) => r.map((x) => ({ group: "Warehouses", id: x.id, title: x.name, sub: x.code, href: `/inventory/warehouses/${x.id}` }))),
    );
  }
  return (await Promise.all(tasks)).flat();
}
