import Link from "next/link";
import { notFound } from "next/navigation";
import { Prisma } from "@prisma/client";
import { cn } from "@/lib/utils";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, Stat, StatusBadge, LinkButton, STAT_GROUP } from "@/components/ui";
import { BarList } from "@/components/bars";
import { Toolbar, type SP } from "@/components/list";
import { CoilFilters, CoilTable, coilFilterFromParams } from "@/components/coil-table";
import { stockSummary, todayFlows, coilWhere, recentMovements, MOVEMENT_LABEL } from "@/server/queries/inventory";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { fmtMt, fmtDateTime } from "@/lib/utils";

export default async function WarehouseDashboard({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const { id } = await params;
  const sp = await searchParams;
  const w = await db.warehouse.findUnique({ where: { id } });
  if (!w) notFound();
  const base = { warehouseId: id, status: { in: ON_HAND_STATUSES } };
  const [s, t, pendingIn, pendingOut, byLoc, recent, ewb] = await Promise.all([
    stockSummary(base),
    todayFlows(id),
    db.stockTransfer.findMany({ where: { toWarehouseId: id, status: { in: ["REQUESTED", "IN_TRANSIT"] } }, include: { fromWarehouse: true, _count: { select: { items: true } } } }),
    db.stockTransfer.findMany({ where: { fromWarehouseId: id, status: { in: ["REQUESTED", "IN_TRANSIT"] } }, include: { toWarehouse: true, _count: { select: { items: true } } } }),
    db.$queryRaw<{ id: string | null; code: string | null; name: string | null; kg: number; coils: bigint }[]>(Prisma.sql`
      SELECT l.id, l.code, l.name, SUM(i."currentWeightKg")::float AS kg, COUNT(*) AS coils FROM "InventoryCoil" i LEFT JOIN "Location" l ON l.id = i."locationId"
      WHERE i."warehouseId" = ${id} AND i.status::text IN (${Prisma.join(ON_HAND_STATUSES)}) GROUP BY l.id, l.code, l.name ORDER BY kg DESC LIMIT 15`),
    recentMovements(8, { warehouseId: id }),
    db.dispatch.count({ where: { warehouseId: id, status: { in: ["DRAFT", "READY"] } } }),
  ]);
  const filter = coilFilterFromParams(sp);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Stock by Warehouse", href: "/inventory/warehouses" }, { label: w.name }]} title={w.name} description={[w.code, w.address, w.city].filter(Boolean).join(" · ")}
        actions={<>{user.permissions.has("transfers.manage") && <LinkButton href={`/operations/transfers/new?from=${id}`}>New transfer</LinkButton>}{user.permissions.has("inward.create") && <LinkButton href={`/operations/inward?warehouse=${id}`} variant="primary">Record inward</LinkButton>}</>} />
      <div className={cn(STAT_GROUP, "md:grid-cols-4 xl:grid-cols-7")}>
        <Stat label="Total stock" value={fmtMt(s.total)} sub={`${s.coils} coils`} />
        <Stat label="Available" tone="ok" value={fmtMt(s.available)} />
        <Stat label="Reserved" tone="info" value={fmtMt(s.reserved)} />
        <Stat label="Processing / hold" tone="warn" value={fmtMt(s.processing + s.hold)} />
        <Stat label="Inward today" value={fmtMt(t.inwardKg)} />
        <Stat label="Outward today" value={fmtMt(t.outwardKg)} />
        <Stat label="Pending transfers" value={pendingIn.length + pendingOut.length} sub={`${ewb} dispatch(es) open`} href="/operations/transfers?status=open" />
      </div>
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2"><CardHeader title="Stock by location" /><CardBody><BarList data={byLoc.map((l) => ({ key: l.id ?? "none", label: l.code ? `${l.code} · ${l.name}` : "Unassigned location", kg: l.kg, coils: Number(l.coils) }))} empty="No stock in this warehouse" /></CardBody></Card>
        <Card>
          <CardHeader title="Transfers" />
          <ul className="divide-y divide-line/70 text-sm">
            {pendingIn.length + pendingOut.length === 0 && <li className="px-4 py-4 text-muted">No open transfers.</li>}
            {pendingIn.map((x) => <li key={x.id} className="flex items-center justify-between px-4 py-2"><Link href={`/operations/transfers/${x.id}`} className="text-accent hover:underline">{x.transferNo}</Link><span className="text-xs text-muted">from {x.fromWarehouse.name} · {x._count.items} coils</span><StatusBadge status={x.status} /></li>)}
            {pendingOut.map((x) => <li key={x.id} className="flex items-center justify-between px-4 py-2"><Link href={`/operations/transfers/${x.id}`} className="text-accent hover:underline">{x.transferNo}</Link><span className="text-xs text-muted">to {x.toWarehouse.name} · {x._count.items} coils</span><StatusBadge status={x.status} /></li>)}
          </ul>
          <CardHeader title="Recent movements" className="border-t" />
          <ul className="divide-y divide-line/70 text-sm">
            {recent.map((m) => <li key={m.id} className="px-4 py-2"><span className="font-medium">{MOVEMENT_LABEL[m.type]}</span>{m.coil && <> · <Link href={`/inventory/coils/${m.coil.id}`} className="num text-[12px] text-accent">{m.coil.coilNo}</Link></>}<div className="text-xs text-muted">{fmtDateTime(m.createdAt)}</div></li>)}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader title="Coils in this warehouse" />
        <Toolbar><CoilFilters /></Toolbar>
        <CoilTable sp={sp} path={`/inventory/warehouses/${id}`} where={coilWhere({ ...filter, warehouseId: id })} showCost={user.permissions.has("inventory.cost")} />
      </Card>
    </>
  );
}
