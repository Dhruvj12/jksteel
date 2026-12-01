import { Prisma } from "@prisma/client";
import { Factory, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, statusOptions, OPEN } from "@/components/data-list";
import { fmtDate, titleCase } from "@/lib/utils";

export const metadata = { title: "Processing" };

export default async function Processing({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("processing.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.ProcessingJobWhereInput = {
    status: st === OPEN ? { in: ["DRAFT", "IN_PROGRESS"] } : (st as Prisma.ProcessingJobWhereInput["status"]),
    processType: p.get("type") as Prisma.ProcessingJobWhereInput["processType"],
    ...(p.q ? { OR: [{ jobNo: ci(p.q) }, { machine: ci(p.q) }, { operator: ci(p.q) }, { inputs: { some: { coil: { coilNo: ci(p.q) } } } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.processingJob.findMany({ where, include: { warehouse: true, inputs: { include: { coil: { select: { coilNo: true } } } }, outputs: { select: { weightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.processingJob.count({ where }),
  ]);
  const newBtn = user.permissions.has("processing.manage") && <LinkButton href="/operations/processing/new" variant="primary"><Plus className="h-4 w-4" /> New job</LinkButton>;
  const filtered = !!(p.q || st || p.get("type"));
  return (
    <>
      <PageHeader title="Processing" description="Slitting, cut-to-length and trimming. Parent coils are consumed and new child coils are created, with scrap and loss recorded." actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="job">
          <SearchBox placeholder="Job no., machine, operator, coil…" />
          <FilterSelect param="status" label="Status" options={statusOptions(["DRAFT", "IN_PROGRESS", "COMPLETED", "CANCELLED"])} />
          <FilterSelect param="type" label="Process" options={["SLITTING", "CUT_TO_LENGTH", "TRIMMING", "OTHER"].map((t) => ({ value: t, label: titleCase(t) }))} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/operations/processing" sp={sp} href={(r) => `/operations/processing/${r.id}`}
          empty={{ icon: <Factory className="h-5 w-5" />, title: filtered ? "No jobs match" : "No processing jobs yet", description: filtered ? "Try another search or status." : "Create a job to slit or cut coils. Each output coil keeps a link to its parent for traceability.", action: !filtered && newBtn }}
          cols={[
            { label: "Job", render: (r) => <span className="font-bold text-accent">{r.jobNo}</span> },
            { label: "Process", render: (r) => titleCase(r.processType) },
            { label: "Parent coils", render: (r) => r.inputs.map((i) => i.coil.coilNo).join(", ") },
            { label: "Machine", render: (r) => r.machine ?? "—" },
            { label: "Planned", render: (r) => fmtDate(r.plannedDate) },
            { label: "Input", align: "right", render: (r) => <Weight kg={r.inputs.reduce((s, i) => s + Number(i.consumedWeightKg ?? i.plannedWeightKg), 0)} /> },
            { label: "Output", align: "right", render: (r) => r.outputs.length ? <Weight kg={r.outputs.reduce((s, o) => s + Number(o.weightKg), 0)} /> : "—" },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
