import Link from "next/link";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";
import { requirePagePermission } from "@/lib/auth";
import { Card, CardHeader, CardBody, PageHeader, Stat, LinkButton, Weight, STAT_GROUP, buttonClass } from "@/components/ui";
import { Toolbar, type SP, hrefWith } from "@/components/list";
import { BarList } from "@/components/bars";
import { CoilFilters, CoilTable, coilFilterFromParams } from "@/components/coil-table";
import { coilWhere, stockSummary, stockBy, lowStock, recentMovements, MOVEMENT_LABEL } from "@/server/queries/inventory";
import { fmtMt, fmtInr, fmtDateTime } from "@/lib/utils";

export const metadata = { title: "All Inventory" };

export default async function InventoryOverview({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const filter = coilFilterFromParams(sp);
  const where = coilWhere(filter);
  const [summary, byWh, byCat, byGrade, bySpec, bySupplier, low, recent] = await Promise.all([
    stockSummary(where),
    stockBy("warehouse", where, 8),
    stockBy("category", where, 8),
    stockBy("grade", where, 8),
    stockBy("spec", where, 8),
    stockBy("supplier", where, 8),
    lowStock(6),
    recentMovements(8),
  ]);
  const canCost = user.permissions.has("inventory.cost");
  const filtered = Object.keys(sp).some((k) => !["page", "sort", "dir"].includes(k));
  return (
    <>
      <PageHeader
        title="All Inventory"
        description="Everything the company holds, coil by coil. Filter to see stock by warehouse, product, grade, size or supplier, and open any coil for its full history."
        actions={<>
          {user.permissions.has("reports.export") && <a href={hrefWith("/api/export/coils", sp, { format: "xlsx" })} className={buttonClass("secondary")}><Download className="h-4 w-4" /> Export</a>}
          <LinkButton href="/inventory/coils" variant="secondary">Coil registry</LinkButton>
        </>}
      />
      <div className={cn(STAT_GROUP, "md:grid-cols-3 xl:grid-cols-6")}>
        <Stat label={filtered ? "Stock (filtered)" : "Total stock"} value={fmtMt(summary.total)} sub={`${summary.coils} coils`} />
        <Stat label="Available" tone="ok" value={fmtMt(summary.available)} href={hrefWith("/inventory/coils", sp, { status: "AVAILABLE" })} />
        <Stat label="Reserved" tone="info" value={fmtMt(summary.reserved)} href="/inventory/reservations" />
        <Stat label="In processing" tone="violet" value={fmtMt(summary.processing)} href={hrefWith("/inventory/coils", sp, { status: "IN_PROCESSING" })} />
        <Stat label="Hold / quarantine" tone="warn" value={fmtMt(summary.hold)} href={hrefWith("/inventory/coils", sp, { status: "QUALITY_HOLD" })} />
        {canCost ? <Stat label="Value (at cost)" value={fmtInr(summary.value)} /> : <Stat label="In transit" value={fmtMt(summary.transit)} />}
      </div>

      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card><CardHeader title="By warehouse" /><CardBody><BarList data={byWh} hrefFor={(k) => hrefWith("/inventory", sp, { warehouse: k })} /></CardBody></Card>
        <Card><CardHeader title="By category" /><CardBody><BarList data={byCat} hrefFor={(k) => hrefWith("/inventory", sp, { category: k })} /></CardBody></Card>
        <Card><CardHeader title="By grade" /><CardBody><BarList data={byGrade} hrefFor={(k) => hrefWith("/inventory", sp, { grade: k })} /></CardBody></Card>
        <Card><CardHeader title="By specification" description="Grade · thickness × width" /><CardBody><BarList data={bySpec} /></CardBody></Card>
        <Card><CardHeader title="By supplier" /><CardBody><BarList data={bySupplier} hrefFor={(k) => (k ? hrefWith("/inventory", sp, { supplier: k }) : "/inventory")} /></CardBody></Card>
        <Card>
          <CardHeader title="Low stock" description="Below reorder level" actions={<Link href="/inventory/products" className="text-[13px] font-bold text-accent hover:underline">Products →</Link>} />
          {low.length === 0 ? <p className="px-4 py-6 text-sm text-muted">Nothing below reorder level. Set reorder levels on products to enable alerts.</p> : (
            <ul className="divide-y divide-line/70">
              {low.map((l) => (
                <li key={l.id} className="flex items-center justify-between px-4 py-2 text-sm">
                  <Link href={`/inventory/products/${l.id}`} className="truncate text-ink hover:text-accent">{l.name}</Link>
                  <span className={`num text-[13px] ${l.critical ? "text-bad" : "text-warn"}`}>{fmtMt(l.avail)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader title="Coils" description="Physical stock on hand. Use the status filter to include dispatched or consumed coils." />
        <Toolbar><CoilFilters /></Toolbar>
        <CoilTable sp={sp} path="/inventory" showCost={canCost} />
      </Card>

      <Card>
        <CardHeader title="Recent inventory movements" actions={<Link href="/inventory/history" className="text-[13px] font-bold text-accent hover:underline">Full history →</Link>} />
        <ul className="divide-y divide-line/70">
          {recent.length === 0 && <li className="px-4 py-6 text-sm text-muted">No movements yet.</li>}
          {recent.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{MOVEMENT_LABEL[m.type]}</span>
                {m.coil && <> · <Link href={`/inventory/coils/${m.coil.id}`} className="num text-[12.5px] text-accent hover:underline">{m.coil.coilNo}</Link></>}
                {m.refNo && <span className="text-muted"> · {m.refNo}</span>}
              </span>
              <span className="flex items-center gap-3 text-xs text-muted">
                {Number(m.quantityKg) !== 0 && <span className={Number(m.quantityKg) > 0 ? "text-ok" : "text-bad"}>{Number(m.quantityKg) > 0 ? "+" : ""}<Weight kg={Number(m.quantityKg)} /></span>}
                {m.user?.name ?? "System"} · {fmtDateTime(m.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
