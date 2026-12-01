import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle, AlertTriangle, Info, RefreshCw, Link2 } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, StatusBadge, Notice, Table, THead, TH, TR, TD, Badge } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { findCandidates, type Issue } from "@/server/ewaybill/service";
import { fmtDateTime } from "@/lib/utils";
import { EwbFields } from "./ewb-fields";
import { confirmEwbAction, rejectEwbAction, reextractEwbAction, linkEwbAction, unlinkEwbAction } from "../../actions";

const iso = (d: Date | null, time = false) => (d ? (time ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : d.toISOString().slice(0, 10)) : "");

export default async function EwbDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("ewaybill.view");
  const { id } = await params;
  const e = await db.eWayBill.findUnique({ where: { id }, include: { items: { orderBy: { lineNo: "asc" } }, dispatch: { include: { customer: true, salesOrder: true } } } });
  if (!e) notFound();
  const can = (p: string) => user.permissions.has(p);
  const closed = e.status === "CONFIRMED" || e.status === "REJECTED";
  const issues = ((e.validationIssues as Issue[] | null) ?? []);
  const errors = issues.filter((i) => i.severity === "error");
  const candidates = !closed && !e.dispatch ? await findCandidates(id) : [];
  const doc = e.documentId ? await db.document.findUnique({ where: { id: e.documentId } }) : null;
  const ewbNo = e.ewbNo ? e.ewbNo.replace(/(\d{4})(\d{4})(\d{4})/, "$1 $2 $3") : "Unread document";
  const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
  const initial = {
    ewbNo: s(e.ewbNo), ewbDate: iso(e.ewbDate), validUntil: iso(e.validUntil, true), fromGstin: s(e.fromGstin), fromName: s(e.fromName), toGstin: s(e.toGstin), toName: s(e.toName),
    invoiceNo: s(e.invoiceNo), invoiceDate: iso(e.invoiceDate), challanNo: s(e.challanNo), vehicleNo: s(e.vehicleNo), transporterName: s(e.transporterName), transporterId: s(e.transporterId),
    totalQuantity: s(e.totalQuantity), quantityUnit: s(e.quantityUnit), totalValue: s(e.totalValue),
  };
  const canConfirm = can("ewaybill.verify") && can("dispatch.confirm");
  const blockReason = !e.dispatch ? "Link this E-Way Bill to its dispatch first" : errors.length ? `Resolve ${errors.length} blocking issue(s) first` : e.status !== "MATCHED" ? `Status is ${e.status.toLowerCase().replace(/_/g, " ")}` : undefined;
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "E-Way Bills", href: "/operations/eway-bills" }, { label: ewbNo }]}
        title={<span className="flex flex-wrap items-center gap-3"><span className="num">{ewbNo}</span> <StatusBadge status={e.status} /></span>}
        description={`Read by ${e.extractionMethod ?? "—"}${e.extractionConfidence !== null ? ` · ${Number(e.extractionConfidence)}% average confidence` : ""} · uploaded ${fmtDateTime(e.createdAt)}`}
        actions={!closed && <>
          {can("ewaybill.verify") && <ConfirmAction variant="ghost" tone="danger" label="Reject" title="Reject this E-Way Bill?" description="Use this for duplicates, wrong documents or cancelled E-Way Bills. The dispatch (if linked) is freed." reason={{ label: "Reason", required: true }} confirmLabel="Reject" action={async (r) => { "use server"; return rejectEwbAction(id, r); }} />}
          {can("ewaybill.upload") && <ConfirmAction label="Read again" icon={<RefreshCw className="h-4 w-4" />} title="Read the document again?" description="Replaces the current details with a fresh reading. Corrections you saved will be overwritten." action={async () => { "use server"; return reextractEwbAction(id); }} />}
          {canConfirm && <ConfirmAction variant="primary" label="Confirm dispatch & deduct stock" disabled={!!blockReason} disabledReason={blockReason} title="Confirm the dispatch?" confirmLabel="Confirm & deduct stock"
            description={<>All checks passed. Dispatch <b>{e.dispatch?.dispatchNo}</b> will be confirmed and its coils deducted from stock. This cannot be undone.</>}
            action={async () => { "use server"; return confirmEwbAction(id); }} />}
        </>}
      />
      {e.status === "CONFIRMED" && <Notice tone="ok" className="mb-6">Verified and confirmed{e.verifiedAt ? ` on ${fmtDateTime(e.verifiedAt)}` : ""}. Dispatch {e.dispatch?.dispatchNo} is complete and stock was deducted once.</Notice>}
      {e.status === "REJECTED" && <Notice tone="bad" className="mb-6" title="Rejected">{e.rejectedReason}</Notice>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          {!closed && (
            <Card>
              <CardHeader title={issues.length ? "What needs checking" : "Checks"} description={errors.length ? "Red items block confirmation" : "Nothing blocks confirmation"} />
              <CardBody className="space-y-2">
                {issues.length === 0 && <div className="flex items-center gap-2 text-[13.5px] font-semibold text-ok"><CheckCircle2 className="h-4 w-4" /> Everything matches the dispatch.</div>}
                {issues.map((i, n) => (
                  <div key={n} className="flex items-start gap-2.5 text-[13.5px]">
                    {i.severity === "error" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-bad" /> : i.severity === "warning" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warn" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent" />}
                    <span className={i.severity === "error" ? "font-semibold" : ""}>{i.message}</span>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader title="Dispatch" description="The load this E-Way Bill covers" actions={e.dispatch && !closed && can("ewaybill.verify") && <ConfirmAction size="sm" variant="ghost" label="Unlink" title="Unlink from dispatch?" action={async () => { "use server"; return unlinkEwbAction(id); }} />} />
            {e.dispatch ? (
              <CardBody className="flex flex-wrap items-center gap-x-6 gap-y-1 text-[13.5px]">
                <Link href={`/operations/dispatches/${e.dispatch.id}`} className="text-[15px] font-extrabold text-accent hover:underline">{e.dispatch.dispatchNo}</Link>
                <span className="font-semibold">{e.dispatch.customer.name}</span>
                {e.dispatch.salesOrder && <span>Order {e.dispatch.salesOrder.soNo}</span>}
                <span>Invoice {e.dispatch.invoiceNo ?? "—"}</span><span>Vehicle {e.dispatch.vehicleNo ?? "—"}</span>
                <StatusBadge status={e.dispatch.status} />
              </CardBody>
            ) : candidates.length === 0 ? (
              <CardBody className="text-[13.5px]">No open dispatch looks like this E-Way Bill. Create the dispatch first (from the sales order), then come back and link it.</CardBody>
            ) : (
              <Table>
                <THead><tr><TH>Suggested dispatch</TH><TH>Why it matches</TH><TH align="right">Score</TH>{can("ewaybill.verify") && <TH />}</tr></THead>
                <tbody>{candidates.map((c) => (
                  <TR key={c.dispatchId}>
                    <TD><Link href={`/operations/dispatches/${c.dispatchId}`} className="font-bold text-accent hover:underline">{c.dispatchNo}</Link><div className="text-[12px]">{c.customerName}{c.soNo ? ` · ${c.soNo}` : ""}</div></TD>
                    <TD><div className="flex flex-wrap gap-1">{c.signals.map((sg) => <Badge key={sg.signal} tone={sg.matched ? "ok" : "bad"} className="cursor-help"><span title={sg.detail}>{sg.matched ? "✓" : "✗"} {sg.signal}</span></Badge>)}</div></TD>
                    <TD align="right" className="font-extrabold">{c.score}</TD>
                    {can("ewaybill.verify") && <TD align="right"><ConfirmAction size="sm" variant="secondary" icon={<Link2 className="h-3.5 w-3.5" />} label="Link" title={`Link to ${c.dispatchNo}?`} description="The E-Way Bill is checked against this dispatch straight away." action={async () => { "use server"; return linkEwbAction(id, c.dispatchId); }} /></TD>}
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Details read from the document" description="Amber fields were hard to read: compare them with the document" />
            <CardBody><EwbFields id={id} initial={initial} confidence={(e.fieldConfidence as Record<string, number>) ?? {}} readOnly={closed || !can("ewaybill.verify")} /></CardBody>
          </Card>
          {e.items.length > 0 && (
            <Card>
              <CardHeader title="Goods on the E-Way Bill" />
              <Table>
                <THead><tr><TH>#</TH><TH>HSN</TH><TH>Description</TH><TH align="right">Quantity</TH><TH align="right">Taxable value</TH></tr></THead>
                <tbody>{e.items.map((i) => (
                  <TR key={i.id}><TD>{i.lineNo}</TD><TD>{i.hsnCode ?? "—"}</TD><TD>{i.description ?? "—"}</TD><TD align="right">{i.quantity ? `${Number(i.quantity).toLocaleString("en-IN")} ${i.unit ?? ""}` : "—"}</TD><TD align="right">{i.taxableValue ? `₹${Number(i.taxableValue).toLocaleString("en-IN")}` : "—"}</TD></TR>
                ))}</tbody>
              </Table>
            </Card>
          )}
        </div>
        <Card className="h-fit overflow-hidden xl:sticky xl:top-20 xl:col-span-2">
          <CardHeader title="Document" actions={doc && <a href={`/api/documents/${doc.id}?inline=1`} target="_blank" rel="noreferrer" className="text-[13px] font-bold text-accent hover:underline">Open full size →</a>} />
          {doc ? (doc.mimeType === "application/pdf"
            ? <iframe src={`/api/documents/${doc.id}?inline=1#view=FitH`} className="h-[78vh] w-full rounded-b-[14px]" title="E-Way Bill document" />
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={`/api/documents/${doc.id}?inline=1`} alt="E-Way Bill document" className="w-full rounded-b-[14px]" />
          ) : <CardBody className="text-[13.5px]">No document file.</CardBody>}
        </Card>
      </div>
    </>
  );
}
