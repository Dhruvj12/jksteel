import { Prisma } from "@prisma/client";
import { ArrowLeftRight, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, statusOptions, OPEN } from "@/components/data-list";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Stock Transfers" };

export default async function Transfers({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("transfers.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.StockTransferWhereInput = {
    status: st === OPEN ? { in: ["REQUESTED", "IN_TRANSIT"] } : (st as Prisma.StockTransferWhereInput["status"]),
    ...(p.q ? { OR: [{ transferNo: ci(p.q) }, { vehicleNo: ci(p.q) }, { items: { some: { coil: { coilNo: ci(p.q) } } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.stockTransfer.findMany({ where, include: { fromWarehouse: true, toWarehouse: true, items: { select: { weightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.stockTransfer.count({ where }),
  ]);
  const newBtn = user.permissions.has("transfers.manage") && <LinkButton href="/operations/transfers/new" variant="primary"><Plus className="h-4 w-4" /> New transfer</LinkButton>;
  const filtered = !!(p.q || st);
  return (
    <>
      <PageHeader title="Stock Transfers" description="Coils moving between warehouses: requested, in transit, then received at the destination." actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="transfer">
          <SearchBox placeholder="Transfer no., vehicle, coil…" />
          <FilterSelect param="status" label="Status" options={statusOptions(["REQUESTED", "IN_TRANSIT", "COMPLETED", "CANCELLED"])} />
          <ClearFilters />
        </Toolbar>
        <DataList rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/operations/transfers" sp={sp} href={(r) => `/operations/transfers/${r.id}`}
          empty={{ icon: <ArrowLeftRight className="h-5 w-5" />, title: filtered ? "No transfers match" : "No transfers yet", description: filtered ? "Try another search or status." : "Use a transfer to move coils between warehouses with a full record of who sent and received them.", action: !filtered && newBtn }}
          cols={[
            { label: "Transfer", render: (r) => <span className="font-bold text-accent">{r.transferNo}</span> },
            { label: "From → To", render: (r) => <span className="font-semibold">{r.fromWarehouse.name} → {r.toWarehouse.name}</span> },
            { label: "Requested", render: (r) => fmtDate(r.createdAt) },
            { label: "Vehicle", render: (r) => r.vehicleNo ?? "—" },
            { label: "Coils", align: "right", render: (r) => r.items.length },
            { label: "Weight", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.weightKg), 0)} /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]} />
      </Card>
    </>
  );
}
