import { Prisma } from "@prisma/client";
import { Undo2, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight, Badge } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList } from "@/components/data-list";
import { fmtDate } from "@/lib/utils";

export const metadata = { title: "Returns" };

export default async function Returns({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("returns.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.ReturnWhereInput = {
    type: p.get("type") as Prisma.ReturnWhereInput["type"],
    status: p.get("status") as Prisma.ReturnWhereInput["status"],
    ...(p.q ? { OR: [{ returnNo: ci(p.q) }, { customer: { name: ci(p.q) } }, { supplier: { name: ci(p.q) } }, { documentRef: ci(p.q) }, { items: { some: { coil: { coilNo: ci(p.q) } } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.return.findMany({ where, include: { customer: true, supplier: true, items: { select: { weightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.return.count({ where }),
  ]);
  const can = user.permissions.has("returns.manage");
  const actions = can && <>
    <LinkButton href="/operations/returns/new?type=supplier"><Plus className="h-4 w-4" /> Return to supplier</LinkButton>
    <LinkButton href="/operations/returns/new?type=customer" variant="primary"><Plus className="h-4 w-4" /> Customer return</LinkButton>
  </>;
  const filtered = !!(p.q || p.get("type") || p.get("status"));
  return (
    <>
      <PageHeader title="Returns" description="Material coming back from customers (held until inspected) and material sent back to suppliers." actions={actions} />
      <Card>
        <Toolbar count={total} noun="return">
          <SearchBox placeholder="Return no., customer, supplier, coil…" />
          <FilterSelect param="type" label="Type" options={[{ value: "CUSTOMER_RETURN", label: "From customers" }, { value: "SUPPLIER_RETURN", label: "To suppliers" }]} />
          <FilterSelect param="status" label="Status" options={[{ value: "RECEIVED", label: "Awaiting inspection" }, { value: "INSPECTED", label: "Inspected" }, { value: "DISPATCHED", label: "Sent to supplier" }]} />
          <ClearFilters />
        </Toolbar>
        <DataList rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/operations/returns" sp={sp} href={(r) => `/operations/returns/${r.id}`}
          empty={{ icon: <Undo2 className="h-5 w-5" />, title: filtered ? "No returns match" : "No returns recorded", description: filtered ? "Try another search or filter." : "When a customer sends material back, record it here: the weight goes back onto the original coil, on hold until inspected." }}
          cols={[
            { label: "Return", render: (r) => <span className="font-bold text-accent">{r.returnNo}</span> },
            { label: "Type", render: (r) => <Badge tone={r.type === "CUSTOMER_RETURN" ? "info" : "neutral"}>{r.type === "CUSTOMER_RETURN" ? "From customer" : "To supplier"}</Badge> },
            { label: "Party", render: (r) => <span className="font-semibold">{r.customer?.name ?? r.supplier?.name ?? "—"}</span> },
            { label: "Date", render: (r) => fmtDate(r.createdAt) },
            { label: "Reason", render: (r) => <span className="line-clamp-1 max-w-[240px]">{r.reason}</span> },
            { label: "Weight", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.weightKg), 0)} /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status === "RECEIVED" ? "PENDING_INSPECTION" : r.status} /> },
          ]} />
      </Card>
    </>
  );
}
