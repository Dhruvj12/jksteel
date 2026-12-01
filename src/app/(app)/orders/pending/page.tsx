import Link from "next/link";
import { Hourglass } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Weight, StatusBadge, STAT_GROUP, Stat, Table, THead, TH, TD, EmptyState } from "@/components/ui";
import { Toolbar, type SP, listParams } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { RowLink } from "@/components/client/row-link";
import { OPEN_SO_STATUSES } from "@/server/services/sales";
import { fmtDate, fmtMt, fmtNum, daysSince, cn } from "@/lib/utils";

export const metadata = { title: "Pending Orders" };

/** Every open order line with weight still to reserve or dispatch, oldest promise first. */
export default async function PendingOrders({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("sales.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const items = await db.salesOrderItem.findMany({
    where: {
      salesOrder: { status: { in: OPEN_SO_STATUSES }, warehouseId: p.get("warehouse"), ...(p.q ? { OR: [{ soNo: ci(p.q) }, { customer: { name: ci(p.q) } }] } : {}) },
      ...(p.q ? {} : {}),
    },
    include: { product: true, salesOrder: { include: { customer: true } }, reservations: { where: { status: "ACTIVE" } } },
    orderBy: [{ salesOrder: { expectedDispatch: { sort: "asc", nulls: "last" } } }, { salesOrder: { orderDate: "asc" } }],
    take: 500,
  });
  const rows = items.map((i) => {
    const reserved = i.reservations.reduce((s, r) => s + Number(r.weightKg), 0);
    const toDispatch = Math.max(0, Number(i.orderedWeightKg) - Number(i.dispatchedWeightKg));
    return { ...i, reserved, toDispatch, toReserve: Math.max(0, toDispatch - reserved) };
  }).filter((r) => r.toDispatch > 0.001 && (p.get("show") !== "unreserved" || r.toReserve > 0.001));
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const late = rows.filter((r) => r.salesOrder.expectedDispatch && r.salesOrder.expectedDispatch < new Date()).length;
  return (
    <>
      <PageHeader title="Pending Orders" description="Every confirmed order line that still has weight to reserve or dispatch, with the oldest promise first." />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Open lines" value={rows.length} />
        <Stat label="To dispatch" value={fmtMt(rows.reduce((s, r) => s + r.toDispatch, 0))} />
        <Stat label="Not yet reserved" tone="warn" value={fmtMt(rows.reduce((s, r) => s + r.toReserve, 0))} sub="Needs stock allocated" />
        <Stat label="Past promised date" tone={late ? "bad" : undefined} value={late} />
      </div>
      <Card>
        <Toolbar count={rows.length} noun="line">
          <SearchBox placeholder="SO no. or customer…" />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <FilterSelect param="show" label="Lines" options={[{ value: "unreserved", label: "Only lines needing stock" }]} />
          <ClearFilters />
        </Toolbar>
        {rows.length === 0 ? <EmptyState icon={<Hourglass className="h-5 w-5" />} title="Nothing pending" description="All confirmed orders are fully dispatched. New confirmed orders will appear here until they are supplied." /> : (
          <Table>
            <THead><tr><TH>Order</TH><TH>Customer</TH><TH>Product</TH><TH>Promised</TH><TH align="right">To dispatch</TH><TH align="right">Reserved</TH><TH align="right">Still to reserve</TH><TH>Status</TH></tr></THead>
            <tbody>
              {rows.map((r) => {
                const due = r.salesOrder.expectedDispatch;
                const isLate = due && due < new Date();
                return (
                  <RowLink key={r.id} href={`/orders/sales/${r.salesOrderId}`}>
                    <TD><Link href={`/orders/sales/${r.salesOrderId}`} className="font-bold text-accent">{r.salesOrder.soNo}</Link><div className="text-[12px] text-muted">{daysSince(r.salesOrder.orderDate)} days old</div></TD>
                    <TD className="font-semibold">{r.salesOrder.customer.name}</TD>
                    <TD>{r.product.name}<div className="text-[12px] text-muted">{[r.grade, r.thicknessMm && `${fmtNum(r.thicknessMm, 3)} × ${fmtNum(r.widthMm)}`].filter(Boolean).join(" · ")}</div></TD>
                    <TD className={isLate ? "font-bold text-bad" : ""}>{due ? `${fmtDate(due)}${isLate ? " · late" : ""}` : "—"}</TD>
                    <TD align="right" className="font-bold"><Weight kg={r.toDispatch} /></TD>
                    <TD align="right"><Weight kg={r.reserved} /></TD>
                    <TD align="right" className={r.toReserve > 0 ? "font-bold text-warn" : "text-ok"}>{r.toReserve > 0 ? <Weight kg={r.toReserve} /> : "Covered"}</TD>
                    <TD><StatusBadge status={r.salesOrder.status} /></TD>
                  </RowLink>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
