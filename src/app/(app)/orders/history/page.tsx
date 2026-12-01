import { Prisma } from "@prisma/client";
import { History } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, FilterInput, ClearFilters } from "@/components/client/controls";
import { DataList } from "@/components/data-list";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Order History" };

/** Closed sales orders (dispatched, completed, cancelled) for look-ups and repeat orders. */
export default async function OrderHistory({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("sales.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.SalesOrderWhereInput = {
    status: st ? (st as Prisma.SalesOrderWhereInput["status"]) : { in: ["DISPATCHED", "COMPLETED", "CANCELLED"] },
    customerId: p.get("customer"),
    orderDate: p.get("from") || p.get("to") ? { gte: p.get("from") ? new Date(p.get("from")!) : undefined, lte: p.get("to") ? new Date(`${p.get("to")}T23:59:59`) : undefined } : undefined,
    ...(p.q ? { OR: [{ soNo: ci(p.q) }, { customer: { name: ci(p.q) } }, { customerPoNo: ci(p.q) }] } : {}),
  };
  const [rows, total, customers] = await Promise.all([
    db.salesOrder.findMany({ where, include: { customer: true, items: { select: { orderedWeightKg: true, dispatchedWeightKg: true } }, _count: { select: { dispatches: true } } }, orderBy: { orderDate: "desc" }, skip: p.skip, take: p.pageSize }),
    db.salesOrder.count({ where }),
    db.customer.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);
  return (
    <>
      <PageHeader title="Order History" description="Sales orders that are fully dispatched, closed or cancelled." />
      <Card>
        <Toolbar count={total} noun="order">
          <SearchBox placeholder="SO no., customer, customer PO…" />
          <FilterSelect param="status" label="Status" options={[{ value: "DISPATCHED", label: "Dispatched" }, { value: "COMPLETED", label: "Closed" }, { value: "CANCELLED", label: "Cancelled" }]} />
          <FilterSelect param="customer" label="Customer" options={customers.map((c) => ({ value: c.id, label: c.name }))} />
          <FilterInput param="from" placeholder="From" label="Ordered from" type="date" className="w-[150px]" />
          <FilterInput param="to" placeholder="To" label="Ordered to" type="date" className="w-[150px]" />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/orders/history" sp={sp} href={(r) => `/orders/sales/${r.id}`}
          empty={{ icon: <History className="h-5 w-5" />, title: "No closed orders yet", description: "Orders move here once they are fully dispatched, closed or cancelled." }}
          cols={[
            { label: "SO no.", render: (r) => <span className="font-bold text-accent">{r.soNo}</span> },
            { label: "Customer", render: (r) => <span className="font-semibold">{r.customer.name}</span> },
            { label: "Ordered on", render: (r) => fmtDate(r.orderDate) },
            { label: "Ordered", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.orderedWeightKg), 0)} compact /> },
            { label: "Dispatched", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.dispatchedWeightKg), 0)} compact /> },
            { label: "Dispatches", align: "right", render: (r) => r._count.dispatches },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
