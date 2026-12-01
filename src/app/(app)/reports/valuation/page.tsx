import { Prisma } from "@prisma/client";
import { Download } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader, STAT_GROUP, Stat, Table, THead, TH, TR, TD, Notice, buttonClass } from "@/components/ui";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { fmtInr, fmtMt, cn } from "@/lib/utils";

export const metadata = { title: "Stock valuation" };

type Row = { wh: string; cat: string; kg: number; value: number; uncosted: number; coils: bigint };

/** Value of stock on hand = remaining weight × coil cost (falls back to the product's standard cost). */
export default async function Valuation() {
  const user = await requirePagePermission("inventory.cost");
  const rows = await db.$queryRaw<Row[]>(Prisma.sql`
    SELECT w.name AS wh, c.name AS cat, SUM(i."currentWeightKg")::float AS kg,
           SUM(i."currentWeightKg" * COALESCE(i."costPerKg", p."standardCostPerKg", 0))::float AS value,
           SUM(CASE WHEN COALESCE(i."costPerKg", p."standardCostPerKg") IS NULL THEN i."currentWeightKg" ELSE 0 END)::float AS uncosted,
           COUNT(*) AS coils
    FROM "InventoryCoil" i JOIN "Product" p ON p.id = i."productId" JOIN "Category" c ON c.id = p."categoryId" JOIN "Warehouse" w ON w.id = i."warehouseId"
    WHERE i.status::text IN (${Prisma.join(ON_HAND_STATUSES)}) AND i."currentWeightKg" > 0
    GROUP BY w.name, c.name ORDER BY w.name, value DESC`);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const kg = rows.reduce((s, r) => s + r.kg, 0);
  const uncosted = rows.reduce((s, r) => s + r.uncosted, 0);
  const whs = [...new Set(rows.map((r) => r.wh))];
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Reports", href: "/reports" }, { label: "Stock valuation" }]} title="Stock valuation"
        description="Remaining weight of each coil on hand × its cost per kg (or the product's standard cost if the coil has none)."
        actions={user.permissions.has("reports.export") && <a href="/api/export/valuation?format=xlsx" className={buttonClass("secondary")}><Download className="h-4 w-4" /> Coil-level Excel</a>} />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Total value" value={fmtInr(total)} />
        <Stat label="Weight valued" value={fmtMt(kg - uncosted)} />
        <Stat label="Average ₹ / kg" value={kg - uncosted > 0 ? fmtInr(total / (kg - uncosted)) : "—"} />
        <Stat label="Without a cost" tone={uncosted ? "warn" : undefined} value={fmtMt(uncosted)} sub="Not included in the value" href={uncosted ? "/inventory/products" : undefined} />
      </div>
      {uncosted > 0 && <Notice tone="warn" className="mb-6">{fmtMt(uncosted)} of stock has no cost. Set a standard cost on the product, or the cost per kg on each coil, to include it.</Notice>}
      <div className="space-y-6">
        {whs.map((w) => {
          const list = rows.filter((r) => r.wh === w);
          const sub = list.reduce((s, r) => s + r.value, 0);
          return (
            <Card key={w}>
              <CardHeader title={w} description={`${fmtInr(sub)} · ${fmtMt(list.reduce((s, r) => s + r.kg, 0))}`} />
              <Table>
                <THead><tr><TH>Category</TH><TH align="right">Coils</TH><TH align="right">Weight</TH><TH align="right">Value</TH><TH align="right">₹ / kg</TH><TH align="right">Share</TH></tr></THead>
                <tbody>{list.map((r) => (
                  <TR key={r.cat}>
                    <TD className="font-semibold">{r.cat}</TD><TD align="right">{Number(r.coils)}</TD><TD align="right">{fmtMt(r.kg)}</TD>
                    <TD align="right" className="font-bold">{fmtInr(r.value)}</TD><TD align="right">{r.kg - r.uncosted > 0 ? fmtInr(r.value / (r.kg - r.uncosted)) : "—"}</TD>
                    <TD align="right">{total ? `${((r.value / total) * 100).toFixed(1)}%` : "—"}</TD>
                  </TR>
                ))}</tbody>
              </Table>
            </Card>
          );
        })}
        {whs.length === 0 && <Notice tone="info">No stock on hand yet.</Notice>}
      </div>
    </>
  );
}
