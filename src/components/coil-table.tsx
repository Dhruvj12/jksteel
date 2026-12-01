import Link from "next/link";
import { Prisma } from "@prisma/client";
import { Boxes, PackagePlus, FileSpreadsheet, FilterX } from "lucide-react";
import { db } from "@/lib/db";
import { Table, THead, TH, TD, StatusBadge, EmptyState, Weight, DemoTag, LinkButton } from "@/components/ui";
import { RowLink } from "@/components/client/row-link";
import { getCurrentUser } from "@/lib/auth";
import { fmtMt } from "@/lib/utils";
import { SortHeader, Pagination, type SP, listParams } from "@/components/list";
import { SearchBox, FilterSelect, FilterInput, ClearFilters, ActiveFilters, MoreFilters, type FilterLabels } from "@/components/client/controls";
import { fmtDate, fmtNum } from "@/lib/utils";
import { coilWhere, coilFilterFromParams } from "@/server/queries/inventory";

export const COIL_STATUS_OPTIONS = [
  "ON_HAND", "AVAILABLE", "RESERVED", "PARTIALLY_CONSUMED", "IN_PROCESSING", "IN_TRANSIT", "QUALITY_HOLD", "QUARANTINED", "DAMAGED", "RETURNED", "DISPATCHED", "CONSUMED", "ARCHIVED",
].map((s) => ({ value: s, label: s === "ON_HAND" ? "On hand (all)" : s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") }));

export { coilFilterFromParams };

/** Filter bar for coil lists. Options are loaded server-side. */
export async function CoilFilters({ showStatus = true }: { showStatus?: boolean }) {
  const [warehouses, categories, grades, suppliers] = await Promise.all([
    db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.category.findMany({ where: { parentId: null, isActive: true }, orderBy: { sortOrder: "asc" } }),
    db.inventoryCoil.groupBy({ by: ["grade"], where: { grade: { not: null } }, orderBy: { grade: "asc" }, take: 200 }),
    db.supplier.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, take: 300 }),
  ]);
  return (
    <>
      <SearchBox placeholder="Coil ID, heat no., product…" />
      <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
      <FilterSelect param="category" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
      {showStatus && <FilterSelect param="status" label="Status" options={COIL_STATUS_OPTIONS} />}
      <MoreFilters params={["grade", "supplier", "tmin", "tmax", "wmin", "wmax", "from", "to"]}>
        <FilterSelect param="grade" label="Grade" options={grades.map((g) => ({ value: g.grade!, label: g.grade! }))} />
        <FilterSelect param="supplier" label="Supplier" options={suppliers.map((s) => ({ value: s.id, label: s.name }))} />
        <div className="flex items-center gap-1">
          <FilterInput param="tmin" placeholder="Thk min" label="Thk ≥" type="number" className="w-[104px]" />
          <FilterInput param="tmax" placeholder="Thk max" label="Thk ≤" type="number" className="w-[104px]" />
        </div>
        <div className="flex items-center gap-1">
          <FilterInput param="wmin" placeholder="Width min" label="W ≥" type="number" className="w-[108px]" />
          <FilterInput param="wmax" placeholder="Width max" label="W ≤" type="number" className="w-[108px]" />
        </div>
        <div className="flex items-center gap-1">
          <span className="text-[12.5px] font-bold text-ink">Received</span>
          <FilterInput param="from" placeholder="From" label="Received from" type="date" className="w-[150px]" />
          <span className="text-faint">–</span>
          <FilterInput param="to" placeholder="To" label="Received to" type="date" className="w-[150px]" />
        </div>
      </MoreFilters>
      <ClearFilters />
    </>
  );
}

const SORTS: Record<string, Prisma.InventoryCoilOrderByWithRelationInput> = {
  coilNo: { coilNo: "asc" },
  grade: { grade: "asc" },
  thickness: { thicknessMm: "asc" },
  width: { widthMm: "asc" },
  weight: { currentWeightKg: "asc" },
  received: { receivedAt: "asc" },
  status: { status: "asc" },
};

export async function CoilTable({ sp, path, where, showCost }: { sp: SP; path: string; where?: Prisma.InventoryCoilWhereInput; showCost?: boolean }) {
  const p = listParams(sp, { sort: "received", dir: "desc" });
  const w = where ?? coilWhere(coilFilterFromParams(sp));
  const sortKey = SORTS[p.sort ?? "received"] ? (p.sort ?? "received") : "received";
  const orderField = Object.keys(SORTS[sortKey])[0];
  const [rows, total, agg, labels, user] = await Promise.all([
    db.inventoryCoil.findMany({
      where: w,
      include: { product: { select: { name: true } }, warehouse: { select: { code: true, name: true } }, location: { select: { code: true } }, supplier: { select: { name: true } } },
      orderBy: [{ [orderField]: p.dir }, { coilNo: "asc" }],
      skip: p.skip,
      take: p.pageSize,
    }),
    db.inventoryCoil.count({ where: w }),
    db.inventoryCoil.aggregate({ where: w, _sum: { currentWeightKg: true } }),
    coilFilterLabels(),
    getCurrentUser(),
  ]);
  const filtered = Object.keys(labels).some((k) => {
    const v = sp[k];
    return Array.isArray(v) ? v.length > 0 : !!v;
  });
  if (total === 0) {
    // Empty states teach: say why it is empty and offer the next step.
    if (filtered) {
      return (
        <>
          <ActiveFilters labels={labels} />
          <EmptyState icon={<FilterX className="h-5 w-5" />} title="No coils match these filters" description="Remove a filter above, or widen the thickness / width range. Closed coils (dispatched, consumed) only show with Status: Dispatched or Consumed." action={<LinkButton href={path} variant="secondary" scroll={false}>Clear all filters</LinkButton>} />
        </>
      );
    }
    const can = (p: string) => !!user?.permissions.has(p);
    return (
      <EmptyState
        icon={<Boxes className="h-5 w-5" />}
        title="No coils here yet"
        description="Every physical coil gets a Coil ID when it is received. Record a receipt through Inward, or bring in your existing stock with an opening-stock import."
        action={(can("inward.create") || can("admin.import")) && (
          <div className="flex flex-wrap justify-center gap-2">
            {can("admin.import") && <LinkButton href="/admin/import" variant="secondary"><FileSpreadsheet className="h-4 w-4" /> Import opening stock</LinkButton>}
            {can("inward.create") && <LinkButton href="/operations/inward" variant="primary"><PackagePlus className="h-4 w-4" /> Record inward</LinkButton>}
          </div>
        )}
      />
    );
  }
  const totalKg = Number(agg._sum.currentWeightKg ?? 0);
  const sh = (field: string, label: string, align?: "right") => <SortHeader path={path} sp={sp} field={field} current={sortKey} dir={p.dir} align={align}>{label}</SortHeader>;
  return (
    <>
      <ActiveFilters labels={labels} summary={<><span className="font-medium text-ink">{total.toLocaleString("en-IN")}</span> coil{total === 1 ? "" : "s"} · <span className="font-medium text-ink">{fmtMt(totalKg)}</span> remaining</>} />
      <Table>
        <THead>
          <tr>
            {sh("coilNo", "Coil ID")}
            <TH>Product</TH>
            {sh("grade", "Grade")}
            {sh("thickness", "Thk (mm)", "right")}
            {sh("width", "Width (mm)", "right")}
            <TH align="right">Original</TH>
            {sh("weight", "Remaining", "right")}
            <TH align="right">Available</TH>
            <TH>Warehouse</TH>
            {sh("status", "Status")}
            <TH>Supplier</TH>
            {showCost && <TH align="right">Value</TH>}
            {sh("received", "Received")}
          </tr>
        </THead>
        <tbody>
          {rows.map((c) => {
            const cur = Number(c.currentWeightKg);
            const res = Number(c.reservedWeightKg);
            const sellable = ["AVAILABLE", "RESERVED", "PARTIALLY_CONSUMED"].includes(c.status) && c.qualityStatus === "OK";
            return (
              <RowLink key={c.id} href={`/inventory/coils/${c.id}`}>
                <TD mono>
                  <Link href={`/inventory/coils/${c.id}`} className="font-medium text-accent hover:underline">{c.coilNo}</Link>
                  {c.isDemo && <span className="ml-1.5"><DemoTag /></span>}
                  {c.parentCoilId && <span className="ml-1.5 text-[11px] text-faint">child</span>}
                </TD>
                <TD className="max-w-[220px] truncate text-ink-2">{c.product.name}</TD>
                <TD>{c.grade ?? "—"}</TD>
                <TD align="right">{fmtNum(c.thicknessMm, 3)}</TD>
                <TD align="right">{fmtNum(c.widthMm, 1)}</TD>
                <TD align="right" className="text-muted"><Weight kg={Number(c.originalWeightKg)} /></TD>
                <TD align="right" className="font-medium"><Weight kg={cur} /></TD>
                <TD align="right">{sellable ? <Weight kg={cur - res} /> : <span className="text-faint">0</span>}</TD>
                <TD className="whitespace-nowrap text-ink-2">{c.warehouse.code}{c.location ? <span className="text-muted"> / {c.location.code}</span> : ""}</TD>
                <TD><StatusBadge status={c.status} />{c.qualityStatus !== "OK" && c.status !== "QUALITY_HOLD" && c.status !== "QUARANTINED" && <StatusBadge status={c.qualityStatus} className="ml-1" />}</TD>
                <TD className="max-w-[160px] truncate text-ink-2">{c.supplier?.name ?? "—"}</TD>
                {showCost && <TD align="right">{c.costPerKg ? `₹${(cur * Number(c.costPerKg)).toLocaleString("en-IN", { maximumFractionDigits: 0 })}` : "—"}</TD>}
                <TD className="whitespace-nowrap text-muted">{fmtDate(c.receivedAt)}</TD>
              </RowLink>
            );
          })}
        </tbody>
      </Table>
      <Pagination path={path} sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
    </>
  );
}

/** Human labels for the coil filter chips (resolves ids to names). */
async function coilFilterLabels(): Promise<FilterLabels> {
  const [warehouses, categories, suppliers, products] = await Promise.all([
    db.warehouse.findMany({ select: { id: true, name: true } }),
    db.category.findMany({ select: { id: true, name: true } }),
    db.supplier.findMany({ select: { id: true, name: true }, take: 1000 }),
    db.product.findMany({ select: { id: true, name: true }, take: 2000 }),
  ]);
  const map = (rows: { id: string; name: string }[]) => Object.fromEntries(rows.map((r) => [r.id, r.name]));
  const cats = map(categories);
  return {
    q: { label: "Search" },
    warehouse: { label: "Warehouse", values: map(warehouses) },
    category: { label: "Category", values: cats },
    subcategory: { label: "Subcategory", values: cats },
    product: { label: "Product", values: map(products) },
    grade: { label: "Grade" },
    status: { label: "Status", values: Object.fromEntries(COIL_STATUS_OPTIONS.map((o) => [o.value, o.label])) },
    supplier: { label: "Supplier", values: map(suppliers) },
    tmin: { label: "Thk ≥" },
    tmax: { label: "Thk ≤" },
    wmin: { label: "Width ≥" },
    wmax: { label: "Width ≤" },
    from: { label: "Received from", format: "date" },
    to: { label: "Received to", format: "date" },
  };
}
