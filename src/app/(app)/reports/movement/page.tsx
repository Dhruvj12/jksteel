import { Prisma } from "@prisma/client";
import { Download } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, STAT_GROUP, Stat, Table, THead, TH, TR, TD, buttonClass } from "@/components/ui";
import { Toolbar, type SP, hrefWith, listParams } from "@/components/list";
import { FilterInput, FilterSelect, ClearFilters } from "@/components/client/controls";
import { FlowChart } from "@/components/charts";
import { BarList, SERIES } from "@/components/bars";
import { monthlyFlows } from "@/server/queries/inventory";
import { MOVEMENT_LABEL } from "@/server/queries/inventory";
import { fmtMt, fmtDate, cn } from "@/lib/utils";

export const metadata = { title: "Inward & outward" };

export default async function MovementReport({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("reports.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const to = p.get("to") ? new Date(`${p.get("to")}T23:59:59`) : new Date();
  const from = p.get("from") ? new Date(p.get("from")!) : new Date(to.getFullYear(), to.getMonth(), 1);
  const wh = p.get("warehouse");
  const base = { createdAt: { gte: from, lte: to }, ...(wh ? { warehouseId: wh } : {}) };
  const [flows, byType, warehouses, byCustomer, bySupplier] = await Promise.all([
    monthlyFlows(12),
    db.stockMovement.groupBy({ by: ["type"], where: base, _sum: { quantityKg: true }, _count: true }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
    db.$queryRaw<{ id: string; name: string; kg: number; n: bigint }[]>(Prisma.sql`
      SELECT c.id, c.name, SUM(COALESCE(i."actualWeightKg", i."plannedWeightKg"))::float AS kg, COUNT(DISTINCT d.id) AS n
      FROM "Dispatch" d JOIN "DispatchItem" i ON i."dispatchId" = d.id JOIN "Customer" c ON c.id = d."customerId"
      WHERE d.status = 'CONFIRMED' AND d."confirmedAt" BETWEEN ${from} AND ${to} ${wh ? Prisma.sql`AND d."warehouseId" = ${wh}` : Prisma.empty}
      GROUP BY c.id, c.name ORDER BY kg DESC LIMIT 15`),
    db.$queryRaw<{ id: string; name: string; kg: number; n: bigint }[]>(Prisma.sql`
      SELECT s.id, s.name, SUM(i."actualWeightKg")::float AS kg, COUNT(DISTINCT g.id) AS n
      FROM "GRN" g JOIN "GRNItem" i ON i."grnId" = g.id JOIN "Supplier" s ON s.id = g."supplierId"
      WHERE g.status = 'CONFIRMED' AND g."confirmedAt" BETWEEN ${from} AND ${to} ${wh ? Prisma.sql`AND g."warehouseId" = ${wh}` : Prisma.empty}
      GROUP BY s.id, s.name ORDER BY kg DESC LIMIT 15`),
  ]);
  const t = (types: string[]) => byType.filter((x) => types.includes(x.type)).reduce((s, x) => s + Number(x._sum.quantityKg ?? 0), 0);
  const inward = t(["INWARD", "OPENING_STOCK", "RETURN_IN"]);
  const outward = -t(["OUTWARD", "RETURN_OUT"]);
  const consumed = -t(["PROCESSING_CONSUMPTION"]);
  const produced = t(["PROCESSING_OUTPUT"]);
  const adjusted = t(["ADJUSTMENT", "SCRAP"]);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Reports", href: "/reports" }, { label: "Inward & outward" }]} title="Inward & outward"
        description={`${fmtDate(from)} to ${fmtDate(to)}${wh ? ` · ${warehouses.find((w) => w.id === wh)?.name}` : " · all warehouses"}`}
        actions={user.permissions.has("reports.export") && <a href={hrefWith("/api/export/movements", { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10), ...(wh ? { warehouse: wh } : {}) }, { format: "xlsx" })} className={buttonClass("secondary")}><Download className="h-4 w-4" /> Export movements</a>} />
      <Card className="mb-6">
        <Toolbar>
          <FilterInput param="from" placeholder="From" label="From" type="date" className="w-[150px]" />
          <FilterInput param="to" placeholder="To" label="To" type="date" className="w-[150px]" />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <ClearFilters />
        </Toolbar>
        <div className="px-6 py-3 text-[13px]">Defaults to this month. Change the dates to see any period.</div>
      </Card>
      <div className={cn(STAT_GROUP, "md:grid-cols-5")}>
        <Stat label="Received" tone="ok" value={fmtMt(inward)} href={hrefWith("/inventory/history", {}, { type: "INWARD" })} />
        <Stat label="Dispatched" tone="info" value={fmtMt(outward)} href={hrefWith("/inventory/history", {}, { type: "OUTWARD" })} />
        <Stat label="Net change" value={fmtMt(inward - outward + produced - consumed + adjusted)} />
        <Stat label="Processed" value={fmtMt(consumed)} sub={`${fmtMt(produced)} output`} />
        <Stat label="Adjusted / scrapped" tone={adjusted < 0 ? "warn" : undefined} value={fmtMt(adjusted)} />
      </div>
      <Card className="mb-6"><CardHeader title="Last 12 months" description="Weight received vs dispatched per month" /><CardBody><FlowChart data={flows} /></CardBody></Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Dispatched by customer" description="Confirmed dispatches in the period" /><CardBody><BarList data={byCustomer.map((c) => ({ key: c.id, label: `${c.name} · ${Number(c.n)} load(s)`, kg: c.kg }))} hrefFor={(k) => `/company/customers/${k}`} empty="No dispatches in this period" /></CardBody></Card>
        <Card><CardHeader title="Received by supplier" description="Confirmed receipts in the period" /><CardBody><BarList data={bySupplier.map((s) => ({ key: s.id, label: `${s.name} · ${Number(s.n)} GRN(s)`, kg: s.kg }))} hrefFor={(k) => `/company/suppliers/${k}`} color={SERIES[1]} empty="No receipts in this period" /></CardBody></Card>
        <Card className="xl:col-span-2">
          <CardHeader title="All movement types" />
          <Table>
            <THead><tr><TH>Movement</TH><TH align="right">Entries</TH><TH align="right">Net weight change</TH></tr></THead>
            <tbody>{byType.sort((a, b) => b._count - a._count).map((x) => {
              const q = Number(x._sum.quantityKg ?? 0);
              return <TR key={x.type}><TD className="font-semibold">{MOVEMENT_LABEL[x.type] ?? x.type}</TD><TD align="right">{x._count}</TD><TD align="right" className={q > 0 ? "font-bold text-ok" : q < 0 ? "font-bold text-bad" : ""}>{q ? `${q > 0 ? "+" : ""}${q.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg` : "—"}</TD></TR>;
            })}</tbody>
          </Table>
        </Card>
      </div>
    </>
  );
}
