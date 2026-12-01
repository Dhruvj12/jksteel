import Link from "next/link";
import { Warehouse as WhIcon } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, EmptyState, LinkButton } from "@/components/ui";
import { stockSummary, todayFlows } from "@/server/queries/inventory";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { fmtMt } from "@/lib/utils";

export const metadata = { title: "Stock by Warehouse" };

export default async function StockByWarehouse() {
  const user = await requirePagePermission("inventory.view");
  const whs = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" }, include: { _count: { select: { locations: true } } } });
  const data = await Promise.all(whs.map(async (w) => ({ w, s: await stockSummary({ warehouseId: w.id, status: { in: ON_HAND_STATUSES } }), t: await todayFlows(w.id) })));
  return (
    <>
      <PageHeader title="Stock by Warehouse" description="Stock held at each warehouse. A coil is always counted in exactly one warehouse; coils in transit stay with the source until received." actions={user.permissions.has("warehouses.manage") && <LinkButton href="/company/warehouses">Configure warehouses</LinkButton>} />
      {whs.length === 0 ? <Card><EmptyState icon={<WhIcon className="h-5 w-5" />} title="No warehouses configured" /></Card> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {data.map(({ w, s, t }) => (
            <Link key={w.id} href={`/inventory/warehouses/${w.id}`} className="block rounded-[var(--radius-card)] border-2 border-ink bg-surface p-5 shadow-[var(--shadow-card)] transition-transform duration-150 hover:-translate-y-px">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-base font-semibold">{w.name}</div>
                  <div className="text-xs text-muted">{w.code}{w.city ? ` · ${w.city}` : ""} · {w._count.locations} locations</div>
                </div>
                <div className="text-right"><div className="num text-xl font-semibold">{fmtMt(s.total)}</div><div className="text-xs text-muted">{s.coils} coils</div></div>
              </div>
              <div className="mt-4 grid grid-cols-3 gap-3 text-sm sm:grid-cols-6">
                {[["Available", s.available], ["Reserved", s.reserved], ["Processing", s.processing], ["Hold", s.hold], ["In today", t.inwardKg], ["Out today", t.outwardKg]].map(([l, v]) => (
                  <div key={l as string}><div className="text-[11.5px] text-muted">{l}</div><div className="num font-medium">{fmtMt(v as number)}</div></div>
                ))}
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
