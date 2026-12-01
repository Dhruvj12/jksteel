import { Suspense } from "react";
import { Prisma } from "@prisma/client";
import { FileCheck2 } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge, STAT_GROUP, Stat } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, OPEN } from "@/components/data-list";
import { fmtDate, fmtDateTime, cn } from "@/lib/utils";
import { EwbUpload } from "./ewb-upload";

export const metadata = { title: "E-Way Bills" };
const OPEN_STATUSES = ["UPLOADED", "EXTRACTION_FAILED", "PENDING_VERIFICATION", "MATCHED", "MISMATCHED", "DUPLICATE"] as const;

export default async function EwayBills({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("ewaybill.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.EWayBillWhereInput = {
    status: st === OPEN ? { in: [...OPEN_STATUSES] } : (st as Prisma.EWayBillWhereInput["status"]),
    ...(p.q ? { OR: [{ ewbNo: { contains: p.q.replace(/\s/g, "") } }, { invoiceNo: ci(p.q) }, { toName: ci(p.q) }, { vehicleNo: ci(p.q.replace(/\s/g, "")) }, { dispatch: { dispatchNo: ci(p.q) } }] } : {}),
  };
  const [rows, total, counts] = await Promise.all([
    db.eWayBill.findMany({ where, include: { dispatch: { include: { customer: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.eWayBill.count({ where }),
    db.eWayBill.groupBy({ by: ["status"], _count: true }),
  ]);
  const c = (s: string[]) => counts.filter((x) => s.includes(x.status)).reduce((n, x) => n + x._count, 0);
  const filtered = !!(p.q || st);
  return (
    <>
      <PageHeader title="E-Way Bills" description="Upload the E-Way Bill for each load. It is read automatically, checked against the dispatch, and once verified, confirms the dispatch and deducts stock."
        actions={user.permissions.has("ewaybill.upload") && <Suspense><EwbUpload /></Suspense>} />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="To verify" tone="warn" value={c(["UPLOADED", "PENDING_VERIFICATION", "EXTRACTION_FAILED"])} href="/operations/eway-bills?status=PENDING_VERIFICATION" sub="Check the details read" />
        <Stat label="Matched · ready" tone="ok" value={c(["MATCHED"])} href="/operations/eway-bills?status=MATCHED" sub="Confirm to deduct stock" />
        <Stat label="Mismatched / duplicate" tone="bad" value={c(["MISMATCHED", "DUPLICATE"])} href="/operations/eway-bills?status=MISMATCHED" sub="Needs attention" />
        <Stat label="Confirmed" value={c(["CONFIRMED"])} href="/operations/eway-bills?status=CONFIRMED" />
      </div>
      <Card>
        <Toolbar count={total} noun="E-Way Bill">
          <SearchBox placeholder="EWB no., invoice, consignee, vehicle, dispatch…" />
          <FilterSelect param="status" label="Status" options={[{ value: OPEN, label: "Needs action" }, ...["PENDING_VERIFICATION", "EXTRACTION_FAILED", "MATCHED", "MISMATCHED", "DUPLICATE", "CONFIRMED", "REJECTED"].map((s) => ({ value: s, label: s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ") }))]} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/operations/eway-bills" sp={sp} href={(r) => `/operations/eway-bills/${r.id}`}
          empty={{ icon: <FileCheck2 className="h-5 w-5" />, title: filtered ? "No E-Way Bills match" : "No E-Way Bills uploaded yet", description: filtered ? "Try another search or status." : "Upload the E-Way Bill PDF for a load. The system reads the number, GSTINs, invoice, vehicle and quantity, and finds the matching dispatch." }}
          cols={[
            { label: "E-Way Bill no.", render: (r) => <span className="num font-bold text-accent">{r.ewbNo ? r.ewbNo.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3") : "Not read yet"}</span> },
            { label: "Date", render: (r) => fmtDate(r.ewbDate) },
            { label: "Consignee", render: (r) => <span className="font-semibold">{r.toName ?? "—"}</span> },
            { label: "Invoice", render: (r) => r.invoiceNo ?? "—" },
            { label: "Vehicle", render: (r) => r.vehicleNo ?? "—" },
            { label: "Dispatch", render: (r) => r.dispatch ? `${r.dispatch.dispatchNo} · ${r.dispatch.customer.name}` : <span className="text-muted">Not linked</span> },
            { label: "Read", align: "right", render: (r) => r.extractionConfidence !== null ? `${Number(r.extractionConfidence)}%` : "—" },
            { label: "Uploaded", render: (r) => fmtDateTime(r.createdAt) },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
