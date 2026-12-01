import Link from "next/link";
import { Prisma } from "@prisma/client";
import { Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, StatusBadge, EmptyState, Weight, Stat, LinkButton, STAT_GROUP } from "@/components/ui";
import { Toolbar, Pagination, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { fmtDateTime, fmtNum } from "@/lib/utils";
import { ReservationRowActions } from "./row-actions";

export const metadata = { title: "Stock Reservations" };

export default async function Reservations({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const status = (p.get("status") ?? "ACTIVE") as Prisma.StockReservationWhereInput["status"];
  const where: Prisma.StockReservationWhereInput = {
    status: p.get("status") === "ALL" ? undefined : status,
    coil: p.get("warehouse") ? { warehouseId: p.get("warehouse") } : undefined,
    ...(p.q ? { OR: [{ coil: { coilNo: ci(p.q) } }, { salesOrder: { soNo: ci(p.q) } }, { salesOrder: { customer: { name: ci(p.q) } } }] } : {}),
  };
  const [rows, total, agg, warehouses] = await Promise.all([
    db.stockReservation.findMany({ where, include: { coil: { include: { warehouse: true, product: true } }, salesOrder: { include: { customer: true } } }, orderBy: { reservedAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.stockReservation.count({ where }),
    db.stockReservation.aggregate({ where: { status: "ACTIVE" }, _sum: { weightKg: true }, _count: true }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
  ]);
  const canManage = user.permissions.has("reservations.manage");
  return (
    <>
      <PageHeader title="Stock Reservations" description="Weight held on specific coils for confirmed sales orders. Reserved stock stays in physical inventory but cannot be allocated twice." />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Active reservations" value={agg._count} />
        <Stat label="Reserved weight" tone="info" value={<Weight kg={Number(agg._sum.weightKg ?? 0)} compact />} />
      </div>
      <Card>
        <Toolbar count={total} noun="reservation">
          <SearchBox placeholder="Coil ID, SO no., customer…" />
          <FilterSelect param="status" label="Status" options={[{ value: "ACTIVE", label: "Active (default)" }, { value: "CONSUMED", label: "Consumed by dispatch" }, { value: "RELEASED", label: "Released" }, { value: "ALL", label: "All statuses" }]} />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <ClearFilters />
        </Toolbar>
        {total === 0 ? (
          p.q || p.get("warehouse") || (p.get("status") && p.get("status") !== "ACTIVE")
            ? <EmptyState icon={<Bookmark className="h-5 w-5" />} title="No reservations match" description="Try another search, or set Status to All statuses to include released and dispatched reservations." action={<LinkButton href="/inventory/reservations" variant="secondary" scroll={false}>Clear filters</LinkButton>} />
            : <EmptyState icon={<Bookmark className="h-5 w-5" />} title="Nothing is reserved right now" description="Reserving holds weight on a specific coil for a confirmed sales order, so it cannot be sold twice. Open a coil and choose Actions → Reserve, or reserve from the sales order." action={<LinkButton href="/inventory/coils?status=AVAILABLE" variant="secondary">Browse available coils</LinkButton>} />
        ) : (
          <>
            <Table>
              <THead><tr><TH>Coil</TH><TH>Spec</TH><TH>Sales order</TH><TH>Customer</TH><TH align="right">Reserved</TH><TH align="right">Coil remaining</TH><TH>Warehouse</TH><TH>Reserved on</TH><TH>Status</TH>{canManage && <TH />}</tr></THead>
              <tbody>
                {rows.map((r) => (
                  <TR key={r.id}>
                    <TD mono><Link href={`/inventory/coils/${r.coilId}`} className="text-accent hover:underline">{r.coil.coilNo}</Link></TD>
                    <TD className="text-ink-2">{r.coil.grade ?? r.coil.product.name} · {fmtNum(r.coil.thicknessMm, 3)}×{fmtNum(r.coil.widthMm)}</TD>
                    <TD><Link href={`/orders/sales/${r.salesOrderId}`} className="text-accent hover:underline">{r.salesOrder.soNo}</Link></TD>
                    <TD className="max-w-[180px] truncate">{r.salesOrder.customer.name}</TD>
                    <TD align="right" className="font-medium"><Weight kg={Number(r.weightKg)} /></TD>
                    <TD align="right" className="text-muted"><Weight kg={Number(r.coil.currentWeightKg)} /></TD>
                    <TD>{r.coil.warehouse.code}</TD>
                    <TD className="whitespace-nowrap text-muted">{fmtDateTime(r.reservedAt)}</TD>
                    <TD><StatusBadge status={r.status} /></TD>
                    {canManage && <TD>{r.status === "ACTIVE" && <ReservationRowActions id={r.id} weightKg={Number(r.weightKg)} />}</TD>}
                  </TR>
                ))}
              </tbody>
            </Table>
            <Pagination path="/inventory/reservations" sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
          </>
        )}
      </Card>
    </>
  );
}
