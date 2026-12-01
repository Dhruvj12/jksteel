import { Prisma } from "@prisma/client";
import { ShieldCheck } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, EmptyState } from "@/components/ui";
import { Toolbar, Pagination, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, FilterInput, ClearFilters } from "@/components/client/controls";
import { fmtDateTime, titleCase } from "@/lib/utils";

export const metadata = { title: "Audit Logs" };

function diff(before: unknown, after: unknown) {
  if (!before || !after || typeof before !== "object" || typeof after !== "object") return null;
  const b = before as Record<string, unknown>, a = after as Record<string, unknown>;
  const keys = Object.keys(a).filter((k) => JSON.stringify(b[k]) !== JSON.stringify(a[k])).slice(0, 6);
  return keys.length ? keys.map((k) => `${k}: ${JSON.stringify(b[k]) ?? "—"} → ${JSON.stringify(a[k])}`).join(" · ") : null;
}

/** Who did what, when. Append-only. */
export default async function Audit({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("audit.view");
  const sp = await searchParams;
  const p = listParams(sp, { pageSize: 50 });
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.AuditLogWhereInput = {
    userId: p.get("user"),
    entityType: p.get("entity"),
    createdAt: p.get("from") || p.get("to") ? { gte: p.get("from") ? new Date(p.get("from")!) : undefined, lte: p.get("to") ? new Date(`${p.get("to")}T23:59:59`) : undefined } : undefined,
    ...(p.q ? { OR: [{ summary: ci(p.q) }, { action: ci(p.q) }] } : {}),
  };
  const [rows, total, users, entities] = await Promise.all([
    db.auditLog.findMany({ where, include: { user: { select: { name: true } } }, orderBy: { seq: "desc" }, skip: p.skip, take: p.pageSize }),
    db.auditLog.count({ where }),
    db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.auditLog.groupBy({ by: ["entityType"], orderBy: { entityType: "asc" } }),
  ]);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Audit Logs" }]} title="Audit Logs" description="A permanent record of every change, sign-in and export. Entries cannot be edited or deleted." />
      <Card>
        <Toolbar count={total} noun="entry">
          <SearchBox placeholder="What happened…" />
          <FilterSelect param="user" label="User" options={users.map((u) => ({ value: u.id, label: u.name }))} />
          <FilterSelect param="entity" label="Record type" options={entities.map((e) => ({ value: e.entityType, label: titleCase(e.entityType.replace(/([a-z])([A-Z])/g, "$1_$2")) }))} />
          <FilterInput param="from" placeholder="From" label="From" type="date" className="w-[150px]" />
          <FilterInput param="to" placeholder="To" label="To" type="date" className="w-[150px]" />
          <ClearFilters />
        </Toolbar>
        {rows.length === 0 ? <EmptyState icon={<ShieldCheck className="h-5 w-5" />} title="No entries match" description="Try a wider date range or another user." /> : (
          <>
            <Table>
              <THead><tr><TH>When</TH><TH>Who</TH><TH>Action</TH><TH>What happened</TH></tr></THead>
              <tbody>{rows.map((r) => {
                const d = diff(r.before, r.after);
                return (
                  <TR key={r.id}>
                    <TD className="whitespace-nowrap">{fmtDateTime(r.createdAt)}</TD>
                    <TD className="font-semibold">{r.user?.name ?? "System"}</TD>
                    <TD className="whitespace-nowrap text-[12.5px]">{r.action}</TD>
                    <TD className="max-w-[640px]">{r.summary}{d && <div className="mt-0.5 break-all text-[12px] text-muted">{d}</div>}</TD>
                  </TR>
                );
              })}</tbody>
            </Table>
            <Pagination path="/admin/audit" sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
          </>
        )}
      </Card>
    </>
  );
}
