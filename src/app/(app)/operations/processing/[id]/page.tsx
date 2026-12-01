import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, Printer } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, StatusStepper, Weight, Table, THead, TH, TR, TD, LinkButton, STAT_GROUP, Stat } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { getSettings } from "@/server/services/settings";
import { fmtDate, fmtNum, titleCase, cn } from "@/lib/utils";
import { startJobAction, cancelJobAction } from "../../actions";
import { CompleteJob } from "./complete-job";

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("processing.view");
  const { id } = await params;
  const job = await db.processingJob.findUnique({
    where: { id },
    include: { warehouse: true, inputs: { include: { coil: { include: { product: true } } } }, outputs: { include: { coil: true } }, scrap: true },
  });
  if (!job) notFound();
  const can = (p: string) => user.permissions.has(p);
  const [settings, locations] = await Promise.all([getSettings(), db.location.findMany({ where: { warehouseId: job.warehouseId, isActive: true }, orderBy: { code: "asc" } })]);
  const consumed = job.inputs.reduce((s, i) => s + Number(i.consumedWeightKg ?? 0), 0);
  const planned = job.inputs.reduce((s, i) => s + Number(i.plannedWeightKg), 0);
  const out = job.outputs.reduce((s, o) => s + Number(o.weightKg), 0);
  const scrap = job.scrap.reduce((s, x) => s + Number(x.weightKg), 0);
  const done = job.status === "COMPLETED";
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Processing", href: "/operations/processing" }, { label: job.jobNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{job.jobNo} <StatusBadge status={job.status} /></span>}
        description={`${titleCase(job.processType)} · ${job.warehouse.name}${job.machine ? ` · ${job.machine}` : ""}${job.plannedDate ? ` · planned ${fmtDate(job.plannedDate)}` : ""}`}
        actions={<>
          {["DRAFT", "IN_PROGRESS"].includes(job.status) && can("processing.manage") && <ConfirmAction variant="ghost" tone="danger" label="Cancel job" title={`Cancel ${job.jobNo}?`} description="Parent coils go back to available stock unchanged." reason={{ label: "Reason", required: true }} confirmLabel="Cancel job" action={async (r) => { "use server"; return cancelJobAction(id, r); }} />}
          {done && job.outputs.length > 0 && <LinkButton href={`/inventory/labels?job=${id}`} target="_blank"><Printer className="h-4 w-4" /> Print output labels</LinkButton>}
          {job.status === "DRAFT" && can("processing.manage") && <ConfirmAction variant="primary" icon={<Play className="h-4 w-4" />} label="Start job" title="Start processing?" description="The parent coils are marked In processing so they cannot be sold or dispatched until the job is completed or cancelled." action={async () => { "use server"; return startJobAction(id); }} />}
          {job.status === "IN_PROGRESS" && can("processing.complete") && (
            <CompleteJob jobId={id} processType={job.processType} tolerancePct={settings.processing.lossTolerancePct} locations={locations.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
              inputs={job.inputs.map((i) => ({ coilId: i.coilId, coilNo: i.coil.coilNo, plannedKg: Number(i.plannedWeightKg), widthMm: i.coil.widthMm ? Number(i.coil.widthMm) : null, thicknessMm: i.coil.thicknessMm ? Number(i.coil.thicknessMm) : null }))} />
          )}
        </>}
      />
      <Card className="mb-6 px-6 py-4">
        <StatusStepper current={job.status} cancelled={job.status === "CANCELLED"} steps={[{ key: "DRAFT", label: "Planned" }, { key: "IN_PROGRESS", label: "On the line" }, { key: "COMPLETED", label: "Completed" }]} />
      </Card>
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label={done ? "Consumed" : "Planned input"} value={<Weight kg={done ? consumed : planned} compact />} sub={`${job.inputs.length} parent coil(s)`} />
        <Stat label="Output" value={done ? <Weight kg={out} compact /> : "—"} sub={done ? `${job.outputs.length} new coil(s)` : undefined} />
        <Stat label="Scrap" value={done ? <Weight kg={scrap} compact /> : "—"} />
        <Stat label="Yield" tone={done && consumed && out / consumed < 0.95 ? "warn" : undefined} value={done && consumed ? `${((out / consumed) * 100).toFixed(1)}%` : "—"} sub={done && job.lossKg !== null ? `Loss ${Number(job.lossKg).toLocaleString("en-IN")} kg` : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Parent coils" />
            <Table>
              <THead><tr><TH>Coil</TH><TH>Product / spec</TH><TH align="right">Planned</TH><TH align="right">Consumed</TH><TH align="right">Remaining on coil</TH><TH>Status</TH></tr></THead>
              <tbody>{job.inputs.map((i) => (
                <TR key={i.id}>
                  <TD mono><Link href={`/inventory/coils/${i.coilId}`} className="text-accent hover:underline">{i.coil.coilNo}</Link></TD>
                  <TD><span className="font-semibold">{i.coil.product.name}</span><div className="text-[12px] text-muted">{[i.coil.grade, `${fmtNum(i.coil.thicknessMm, 3)} × ${fmtNum(i.coil.widthMm)}`].filter(Boolean).join(" · ")}</div></TD>
                  <TD align="right"><Weight kg={Number(i.plannedWeightKg)} /></TD>
                  <TD align="right" className="font-bold">{i.consumedWeightKg !== null ? <Weight kg={Number(i.consumedWeightKg)} /> : "—"}</TD>
                  <TD align="right"><Weight kg={Number(i.coil.currentWeightKg)} /></TD>
                  <TD><StatusBadge status={i.coil.status} /></TD>
                </TR>
              ))}</tbody>
            </Table>
          </Card>
          {done && (
            <Card>
              <CardHeader title="Output coils" description="New coils created by this job, each linked to its parent" />
              <Table>
                <THead><tr><TH>Coil</TH><TH align="right">Width</TH><TH align="right">Length</TH><TH align="right">Pieces</TH><TH align="right">Weight</TH><TH>Status</TH></tr></THead>
                <tbody>{job.outputs.map((o) => (
                  <TR key={o.id}>
                    <TD mono>{o.coil ? <Link href={`/inventory/coils/${o.coil.id}`} className="text-accent hover:underline">{o.coil.coilNo}</Link> : "—"}{o.isResidual && <span className="ml-2 text-[11px] font-normal text-muted">residual</span>}</TD>
                    <TD align="right">{fmtNum(o.widthMm)}</TD><TD align="right">{o.lengthMm ? fmtNum(o.lengthMm) : "—"}</TD><TD align="right">{o.pieces ?? "—"}</TD>
                    <TD align="right" className="font-bold"><Weight kg={Number(o.weightKg)} /></TD>
                    <TD>{o.coil && <StatusBadge status={o.coil.status} />}</TD>
                  </TR>
                ))}</tbody>
              </Table>
            </Card>
          )}
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <KV cols={1} items={[["Machine / line", job.machine], ["Operator", job.operator], ["Started", job.startedAt ? fmtDate(job.startedAt) : null], ["Completed", job.completedAt ? fmtDate(job.completedAt) : null],
                ["Scrap", job.scrap.length ? job.scrap.map((x) => `${titleCase(x.scrapType)} ${Number(x.weightKg).toLocaleString("en-IN")} kg`).join(", ") : null], ["Plan / remarks", job.remarks]]} />
            </CardBody>
          </Card>
          <Attachments entityType="PROCESSING" entityId={job.id} />
        </div>
      </div>
    </>
  );
}
