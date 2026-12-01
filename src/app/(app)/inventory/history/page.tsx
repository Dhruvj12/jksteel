import Link from "next/link";
import { History, Download } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, EmptyState, buttonClass } from "@/components/ui";
import { Toolbar, Pagination, listParams, hrefWith, type SP } from "@/components/list";
import { SearchBox, FilterSelect, FilterInput, ClearFilters } from "@/components/client/controls";
import { MOVEMENT_LABEL } from "@/server/queries/inventory";
import { movementWhere } from "@/server/queries/movements";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Inventory History" };

const REF_HREF: Record<string, string> = { GRN: "/operations/grn/", DISPATCH: "/operations/dispatches/", PROCESSING: "/operations/processing/", TRANSFER: "/operations/transfers/", RETURN: "/operations/returns/", SALES_ORDER: "/orders/sales/" };

/** The append-only stock ledger: every change to every coil, newest first. */
export default async function InventoryHistory({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const p = listParams(sp, { pageSize: 50 });
  const where = movementWhere(sp);
  const [rows, total, warehouses] = await Promise.all([
    db.stockMovement.findMany({ where, include: { coil: { select: { id: true, coilNo: true } }, user: { select: { name: true } }, warehouse: { select: { code: true } } }, orderBy: { seq: "desc" }, skip: p.skip, take: p.pageSize }),
    db.stockMovement.count({ where }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader title="Inventory History" description="Every stock movement, in order. Entries are permanent: corrections appear as new entries, never as edits."
        actions={user.permissions.has("reports.export") && <a href={hrefWith("/api/export/movements", sp, { format: "xlsx" })} className={buttonClass("secondary")}><Download className="h-4 w-4" /> Excel</a>} />
      <Card>
        <Toolbar count={total} noun="movement">
          <SearchBox placeholder="Coil ID, document no., note…" />
          <FilterSelect param="type" label="Movement" options={Object.entries(MOVEMENT_LABEL).map(([value, label]) => ({ value, label }))} />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <FilterInput param="from" placeholder="From" label="From" type="date" className="w-[150px]" />
          <FilterInput param="to" placeholder="To" label="To" type="date" className="w-[150px]" />
          <ClearFilters />
        </Toolbar>
        {rows.length === 0 ? <EmptyState icon={<History className="h-5 w-5" />} title="No movements found" description="Movements are recorded automatically by receipts, dispatches, processing, transfers, returns and adjustments." /> : (
          <>
            <Table>
              <THead><tr><TH>When</TH><TH>Movement</TH><TH>Coil</TH><TH align="right">Change</TH><TH align="right">Weight after</TH><TH>Reference</TH><TH>Warehouse</TH><TH>By</TH><TH>Note</TH></tr></THead>
              <tbody>{rows.map((m) => {
                const q = Number(m.quantityKg);
                const href = m.refType && m.refId ? REF_HREF[m.refType] : undefined;
                return (
                  <TR key={m.id}>
                    <TD className="whitespace-nowrap">{fmtDateTime(m.createdAt)}</TD>
                    <TD className="font-semibold">{MOVEMENT_LABEL[m.type] ?? m.type}</TD>
                    <TD mono>{m.coil ? <Link href={`/inventory/coils/${m.coil.id}`} className="text-accent hover:underline">{m.coil.coilNo}</Link> : "—"}</TD>
                    <TD align="right" className={q > 0 ? "font-bold text-ok" : q < 0 ? "font-bold text-bad" : "text-muted"}>{q ? `${q > 0 ? "+" : ""}${q.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg` : "—"}</TD>
                    <TD align="right">{m.afterWeightKg !== null ? `${Number(m.afterWeightKg).toLocaleString("en-IN")} kg` : "—"}</TD>
                    <TD>{m.refNo ? (href ? <Link href={`${href}${m.refId}`} className="font-bold text-accent hover:underline">{m.refNo}</Link> : m.refNo) : "—"}{m.documentRef && <div className="text-[12px] text-muted">{m.documentRef}</div>}</TD>
                    <TD>{m.warehouse?.code ?? "—"}</TD>
                    <TD>{m.user?.name ?? "System"}</TD>
                    <TD className="max-w-[260px] text-[12.5px]">{m.notes}</TD>
                  </TR>
                );
              })}</tbody>
            </Table>
            <Pagination path="/inventory/history" sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
          </>
        )}
      </Card>
    </>
  );
}
