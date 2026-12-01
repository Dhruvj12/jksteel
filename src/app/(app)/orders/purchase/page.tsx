import { Prisma } from "@prisma/client";
import { ClipboardList, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, statusOptions, OPEN } from "@/components/data-list";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Purchase Orders" };
const STATUSES = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"];

export default async function PurchaseOrders({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("purchase.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.PurchaseOrderWhereInput = {
    status: st === OPEN ? { in: ["DRAFT", "PENDING_APPROVAL", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED"] } : (st as Prisma.PurchaseOrderWhereInput["status"]),
    supplierId: p.get("supplier"),
    ...(p.q ? { OR: [{ poNo: ci(p.q) }, { supplier: { name: ci(p.q) } }, { supplierRef: ci(p.q) }] } : {}),
  };
  const [rows, total, suppliers] = await Promise.all([
    db.purchaseOrder.findMany({ where, include: { supplier: true, warehouse: true, items: { select: { orderedWeightKg: true, receivedWeightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.purchaseOrder.count({ where }),
    db.supplier.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const canManage = user.permissions.has("purchase.manage");
  const newBtn = canManage && <LinkButton href="/orders/purchase/new" variant="primary"><Plus className="h-4 w-4" /> New purchase order</LinkButton>;
  return (
    <>
      <PageHeader title="Purchase Orders" description="Material ordered from suppliers. Receipts against a PO update what is still pending." actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="purchase order">
          <SearchBox placeholder="PO no., supplier, reference…" />
          <FilterSelect param="status" label="Status" options={statusOptions(STATUSES)} />
          <FilterSelect param="supplier" label="Supplier" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/orders/purchase" sp={sp}
          href={(r) => `/orders/purchase/${r.id}`}
          empty={{ icon: <ClipboardList className="h-5 w-5" />, title: p.q || st ? "No purchase orders match" : "No purchase orders yet", description: p.q || st ? "Try another search or status." : "Create a purchase order when you order coils from a supplier. Goods receipts can then be recorded against it.", action: !(p.q || st) && newBtn }}
          cols={[
            { label: "PO no.", render: (r) => <span className="font-bold text-accent">{r.poNo}</span> },
            { label: "Supplier", render: (r) => <span className="font-semibold">{r.supplier.name}</span> },
            { label: "Order date", render: (r) => fmtDate(r.orderDate) },
            { label: "Expected", render: (r) => <span className={r.expectedDate && r.expectedDate < new Date() && !["RECEIVED", "CANCELLED"].includes(r.status) ? "font-bold text-bad" : ""}>{fmtDate(r.expectedDate)}</span> },
            { label: "Ordered", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.orderedWeightKg), 0)} compact /> },
            { label: "Received", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.receivedWeightKg), 0)} compact /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
