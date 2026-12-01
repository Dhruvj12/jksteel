import { Prisma } from "@prisma/client";
import { ClipboardList, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, statusOptions, OPEN } from "@/components/data-list";
import { OPEN_SO_STATUSES } from "@/server/services/sales";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Sales Orders" };
const STATUSES = ["DRAFT", "PENDING_APPROVAL", "CONFIRMED", "PENDING_ALLOCATION", "PARTIALLY_ALLOCATED", "ALLOCATED", "PARTIALLY_DISPATCHED", "DISPATCHED", "COMPLETED", "CANCELLED"];

export default async function SalesOrders({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("sales.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.SalesOrderWhereInput = {
    status: st === OPEN ? { in: ["DRAFT", "PENDING_APPROVAL", ...OPEN_SO_STATUSES] } : (st as Prisma.SalesOrderWhereInput["status"]),
    customerId: p.get("customer"),
    ...(p.q ? { OR: [{ soNo: ci(p.q) }, { customer: { name: ci(p.q) } }, { customerPoNo: ci(p.q) }] } : {}),
  };
  const [rows, total, customers] = await Promise.all([
    db.salesOrder.findMany({ where, include: { customer: true, items: { select: { orderedWeightKg: true, dispatchedWeightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.salesOrder.count({ where }),
    db.customer.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  const newBtn = user.permissions.has("sales.manage") && <LinkButton href="/orders/sales/new" variant="primary"><Plus className="h-4 w-4" /> New sales order</LinkButton>;
  const filtered = !!(p.q || st || p.get("customer"));
  return (
    <>
      <PageHeader title="Sales Orders" description="What customers have ordered. Confirm an order, reserve coils against it, then dispatch." actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="sales order">
          <SearchBox placeholder="SO no., customer, customer PO…" />
          <FilterSelect param="status" label="Status" options={statusOptions(STATUSES)} />
          <FilterSelect param="customer" label="Customer" options={customers.map((s) => ({ value: s.id, label: s.name }))} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/orders/sales" sp={sp}
          href={(r) => `/orders/sales/${r.id}`}
          empty={{ icon: <ClipboardList className="h-5 w-5" />, title: filtered ? "No sales orders match" : "No sales orders yet", description: filtered ? "Try another search or status." : "Create a sales order when a customer places an order. You can then reserve coils for it and dispatch.", action: !filtered && newBtn }}
          cols={[
            { label: "SO no.", render: (r) => <span className="font-bold text-accent">{r.soNo}</span> },
            { label: "Customer", render: (r) => <span className="font-semibold">{r.customer.name}</span> },
            { label: "Customer PO", render: (r) => r.customerPoNo ?? "—" },
            { label: "Order date", render: (r) => fmtDate(r.orderDate) },
            { label: "Ordered", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.orderedWeightKg), 0)} compact /> },
            { label: "Dispatched", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.dispatchedWeightKg), 0)} compact /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
