import Link from "next/link";
import { Prisma } from "@prisma/client";
import { Scale } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge, Weight, Table, THead, TH, TR, TD, EmptyState, Notice } from "@/components/ui";
import { Toolbar, Pagination, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { ConfirmAction } from "@/components/client/dialogs";
import { fmtDateTime, titleCase } from "@/lib/utils";
import { decideAdjustmentAction } from "../actions";

export const metadata = { title: "Stock Adjustments" };

export default async function Adjustments({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.StockAdjustmentWhereInput = {
    status: p.get("status") as Prisma.StockAdjustmentWhereInput["status"],
    reason: p.get("reason") as Prisma.StockAdjustmentWhereInput["reason"],
    ...(p.q ? { OR: [{ adjustmentNo: ci(p.q) }, { coil: { coilNo: ci(p.q) } }, { reasonNote: ci(p.q) }] } : {}),
  };
  const [rows, total, pending] = await Promise.all([
    db.stockAdjustment.findMany({ where, include: { coil: { include: { warehouse: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], skip: p.skip, take: p.pageSize }),
    db.stockAdjustment.count({ where }),
    db.stockAdjustment.count({ where: { status: "PENDING" } }),
  ]);
  const users = new Map((await db.user.findMany({ where: { id: { in: [...new Set(rows.flatMap((r) => [r.requestedById, r.approvedById]).filter(Boolean) as string[])] } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));
  const canApprove = user.permissions.has("adjustments.approve");
  return (
    <>
      <PageHeader title="Stock Adjustments" description="Corrections to coil weight or condition. Nothing changes silently: every adjustment records the old and new value, the reason and who approved it." />
      {pending > 0 && canApprove && <Notice tone="warn" className="mb-6">{pending} adjustment{pending > 1 ? "s are" : " is"} waiting for your approval. Approving applies the change to the coil immediately.</Notice>}
      <Card>
        <Toolbar count={total} noun="adjustment">
          <SearchBox placeholder="Adjustment no., coil, reason…" />
          <FilterSelect param="status" label="Status" options={[{ value: "PENDING", label: "Awaiting approval" }, { value: "APPROVED", label: "Applied" }, { value: "REJECTED", label: "Rejected" }]} />
          <FilterSelect param="reason" label="Reason" options={["WEIGHT_CORRECTION", "PHYSICAL_RECONCILIATION", "DAMAGED", "MISSING", "SCRAP", "QUALITY_CHANGE", "OTHER"].map((r) => ({ value: r, label: titleCase(r) }))} />
          <ClearFilters />
        </Toolbar>
        {total === 0 ? <EmptyState icon={<Scale className="h-5 w-5" />} title="No adjustments" description="To correct a coil's weight or mark it damaged, open the coil and choose Actions → Request stock adjustment." /> : (
          <>
            <Table>
              <THead><tr><TH>No.</TH><TH>Coil</TH><TH>Reason</TH><TH align="right">Before</TH><TH align="right">After</TH><TH align="right">Change</TH><TH>Requested</TH><TH>Status</TH>{canApprove && <TH />}</tr></THead>
              <tbody>{rows.map((a) => {
                const diff = Number(a.newWeightKg) - Number(a.oldWeightKg);
                return (
                  <TR key={a.id}>
                    <TD className="font-bold">{a.adjustmentNo}</TD>
                    <TD mono><Link href={`/inventory/coils/${a.coilId}`} className="text-accent hover:underline">{a.coil.coilNo}</Link><div className="text-[12px] font-normal text-muted">{a.coil.warehouse.code}</div></TD>
                    <TD><span className="font-semibold">{titleCase(a.reason)}</span><div className="max-w-[280px] text-[12px]">{a.reasonNote}</div>{a.newStatus && <div className="text-[12px]">Status → {titleCase(a.newStatus)}</div>}</TD>
                    <TD align="right"><Weight kg={Number(a.oldWeightKg)} /></TD>
                    <TD align="right"><Weight kg={Number(a.newWeightKg)} /></TD>
                    <TD align="right" className={diff < 0 ? "font-bold text-bad" : diff > 0 ? "font-bold text-ok" : ""}>{diff ? `${diff > 0 ? "+" : ""}${diff.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg` : "—"}</TD>
                    <TD className="whitespace-nowrap">{fmtDateTime(a.createdAt)}<div className="text-[12px] text-muted">{users.get(a.requestedById) ?? ""}</div></TD>
                    <TD><StatusBadge status={a.status === "APPROVED" ? "COMPLETED" : a.status} />{a.decisionNote && <div className="text-[12px]">{a.decisionNote}</div>}{a.approvedById && <div className="text-[12px] text-muted">by {users.get(a.approvedById)}</div>}</TD>
                    {canApprove && <TD>{a.status === "PENDING" && (
                      <span className="flex gap-1.5">
                        <ConfirmAction size="sm" variant="ghost" tone="danger" label="Reject" title={`Reject ${a.adjustmentNo}?`} reason={{ label: "Why?" }} confirmLabel="Reject" action={async (n) => { "use server"; return decideAdjustmentAction(a.id, "REJECTED", n); }} />
                        <ConfirmAction size="sm" variant="primary" label="Approve" title={`Approve ${a.adjustmentNo}?`} confirmLabel="Approve & apply"
                          description={<>Coil <b>{a.coil.coilNo}</b> changes from <b>{Number(a.oldWeightKg).toLocaleString("en-IN")} kg</b> to <b>{Number(a.newWeightKg).toLocaleString("en-IN")} kg</b>.</>}
                          action={async (n) => { "use server"; return decideAdjustmentAction(a.id, "APPROVED", n); }} reason={{ label: "Note (optional)" }} />
                      </span>
                    )}</TD>}
                  </TR>
                );
              })}</tbody>
            </Table>
            <Pagination path="/inventory/adjustments" sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
          </>
        )}
      </Card>
    </>
  );
}
