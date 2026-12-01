import Link from "next/link";
import { notFound } from "next/navigation";
import { FileUp, Scale } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, StatusStepper, Weight, Table, THead, TH, TR, TD, LinkButton, Notice, STAT_GROUP, Stat } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { Attachments } from "@/components/attachments";
import { getSettings } from "@/server/services/settings";
import { fmtDate, fmtNum, cn } from "@/lib/utils";
import { cancelDispatchAction, confirmDispatchAction, markDispatchReadyAction, updateDispatchTransportAction, confirmEwbAction } from "../../actions";

export default async function DispatchDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("dispatch.view");
  const { id } = await params;
  const [ds, settings] = await Promise.all([
    db.dispatch.findUnique({
      where: { id },
      include: { customer: true, warehouse: true, salesOrder: true, ewayBill: true, items: { include: { coil: { include: { product: true } }, salesOrderItem: { include: { product: true } } } } },
    }),
    getSettings(),
  ]);
  if (!ds) notFound();
  const can = (p: string) => user.permissions.has(p);
  const open = ds.status === "DRAFT" || ds.status === "READY";
  const planned = ds.items.reduce((s, i) => s + Number(i.plannedWeightKg), 0);
  const actual = ds.items.reduce((s, i) => s + Number(i.actualWeightKg ?? 0), 0);
  const weighed = ds.items.filter((i) => i.actualWeightKg).length;
  const ewb = ds.ewayBill;
  const needEwb = settings.dispatch.requireEwayBill;
  const ewbReady = ewb?.status === "MATCHED";
  const transportFields: FieldDef[] = [
    { name: "vehicleNo", label: "Vehicle no." }, { name: "transporter", label: "Transporter" }, { name: "lrNo", label: "LR no." },
    { name: "challanNo", label: "Challan no." }, { name: "invoiceNo", label: "Invoice no." }, { name: "invoiceDate", label: "Invoice date", type: "date" },
  ];
  const weightFields: FieldDef[] = ds.items.map((i) => ({ name: i.id, label: `${i.coil.coilNo} (planned ${Number(i.plannedWeightKg).toLocaleString("en-IN")} kg)`, type: "number" }));
  const confirmBlock = !open ? undefined : needEwb && !ewb ? "Company settings require a verified E-Way Bill. Upload it first." : ewb && !ewbReady ? `The linked E-Way Bill is ${ewb.status.toLowerCase().replace(/_/g, " ")}. Resolve it on the E-Way Bill page.` : undefined;
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Dispatches", href: "/operations/dispatches" }, { label: ds.dispatchNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{ds.dispatchNo} <StatusBadge status={ds.status} /></span>}
        description={`${ds.customer.name} · from ${ds.warehouse.name} · ${fmtDate(ds.dispatchDate)}`}
        actions={<>
          {open && can("dispatch.create") && <ConfirmAction variant="ghost" tone="danger" label="Cancel dispatch" title={`Cancel ${ds.dispatchNo}?`} description="No stock has been deducted, so the coils simply stay available." reason={{ label: "Reason", required: true }} confirmLabel="Cancel dispatch" action={async (r) => { "use server"; return cancelDispatchAction(id, r); }} />}
          {open && can("ewaybill.upload") && !ewb && <LinkButton href={`/operations/eway-bills?upload=1&dispatch=${id}`}><FileUp className="h-4 w-4" /> Upload E-Way Bill</LinkButton>}
          {ds.status === "DRAFT" && can("dispatch.create") && <ConfirmAction label="Mark ready" title="Mark as ready?" description="Use this once the coils are loaded and checked." action={async () => { "use server"; return markDispatchReadyAction(id); }} />}
          {open && can("dispatch.confirm") && (
            ewbReady
              ? <ConfirmAction variant="primary" label="Confirm & deduct stock" title={`Confirm ${ds.dispatchNo}?`} confirmLabel="Confirm dispatch" description={<>The E-Way Bill <b>{ewb!.ewbNo}</b> is verified. This deducts <b>{(actual || planned).toLocaleString("en-IN")} kg</b> from stock and cannot be undone (returns are recorded separately).</>} action={async () => { "use server"; return confirmEwbAction(ewb!.id); }} />
              : <ConfirmAction variant="primary" label="Confirm & deduct stock" disabled={!!confirmBlock} disabledReason={confirmBlock} title={`Confirm ${ds.dispatchNo} without an E-Way Bill?`} confirmLabel="Confirm dispatch" description={<>This deducts <b>{(actual || planned).toLocaleString("en-IN")} kg</b> from stock using {weighed === ds.items.length ? "the actual weights" : "planned weight where no actual weight is entered"}. It cannot be undone.</>} action={async () => { "use server"; return confirmDispatchAction(id, true); }} />
          )}
        </>}
      />
      <Card className="mb-6 px-6 py-4">
        <StatusStepper current={ds.status === "CONFIRMED" ? "CONFIRMED" : ewbReady ? "EWB" : ds.status} cancelled={ds.status === "CANCELLED"} steps={[
          { key: "DRAFT", label: "Coils chosen" }, { key: "READY", label: "Loaded" }, { key: "EWB", label: "E-Way Bill verified" }, { key: "CONFIRMED", label: "Confirmed · stock deducted" },
        ]} />
      </Card>
      {ds.status === "CONFIRMED" && <Notice tone="ok" className="mb-6">Confirmed {ds.confirmedAt ? fmtDate(ds.confirmedAt) : ""}. Stock has been deducted from each coil below.</Notice>}
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Coils" value={ds.items.length} />
        <Stat label="Planned" value={<Weight kg={planned} compact />} />
        <Stat label="Actual (weighbridge)" value={actual ? <Weight kg={actual} compact /> : "—"} sub={`${weighed} of ${ds.items.length} weighed`} />
        <Stat label="E-Way Bill" value={ewb ? <StatusBadge status={ewb.status} /> : "None"} sub={ewb?.ewbNo ?? (needEwb ? "Required before confirming" : "Optional")} href={ewb ? `/operations/eway-bills/${ewb.id}` : undefined} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Coils on this dispatch" actions={open && can("dispatch.create") && (
            <EntityFormButton title="Enter actual weights" description="Weighbridge weight per coil. Leave blank to use the planned weight." label="Enter actual weights" icon="none" size="sm" fields={weightFields}
              initial={Object.fromEntries(ds.items.map((i) => [i.id, i.actualWeightKg ? String(i.actualWeightKg) : ""]))}
              action={async (v) => { "use server"; const w = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== "" && x !== undefined).map(([k, x]) => [k, Number(x)])); return updateDispatchTransportAction(id, { actualWeights: w }); }}>
            </EntityFormButton>
          )} />
          <Table>
            <THead><tr><TH>Coil</TH><TH>Product / spec</TH><TH>Order line</TH><TH align="right">Planned</TH><TH align="right">Actual</TH><TH align="right">Coil remaining</TH></tr></THead>
            <tbody>
              {ds.items.map((i) => (
                <TR key={i.id}>
                  <TD mono><Link href={`/inventory/coils/${i.coilId}`} className="text-accent hover:underline">{i.coil.coilNo}</Link></TD>
                  <TD><span className="font-semibold">{i.coil.product.name}</span><div className="text-[12px] text-muted">{[i.coil.grade, `${fmtNum(i.coil.thicknessMm, 3)} × ${fmtNum(i.coil.widthMm)}`].filter(Boolean).join(" · ")}</div></TD>
                  <TD>{i.salesOrderItem ? i.salesOrderItem.product.name : "—"}</TD>
                  <TD align="right"><Weight kg={Number(i.plannedWeightKg)} /></TD>
                  <TD align="right" className="font-bold">{i.actualWeightKg ? <Weight kg={Number(i.actualWeightKg)} /> : <span className="font-normal text-muted">—</span>}</TD>
                  <TD align="right"><Weight kg={Number(i.coil.currentWeightKg)} /></TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Transport & documents" actions={open && can("dispatch.create") && (
              <EntityFormButton title="Transport details" icon="edit" label="Edit" size="sm" variant="ghost" fields={transportFields}
                initial={{ vehicleNo: ds.vehicleNo ?? "", transporter: ds.transporter ?? "", lrNo: ds.lrNo ?? "", challanNo: ds.challanNo ?? "", invoiceNo: ds.invoiceNo ?? "", invoiceDate: ds.invoiceDate ? ds.invoiceDate.toISOString().slice(0, 10) : "" }}
                action={async (v) => { "use server"; return updateDispatchTransportAction(id, v as Record<string, string>); }} />
            )} />
            <CardBody>
              <KV cols={1} items={[
                ["Customer", <Link key="c" href={`/company/customers/${ds.customerId}`} className="font-bold text-accent hover:underline">{ds.customer.name}</Link>],
                ["Sales order", ds.salesOrder ? <Link key="s" href={`/orders/sales/${ds.salesOrder.id}`} className="font-bold text-accent hover:underline">{ds.salesOrder.soNo}</Link> : null],
                ["Vehicle", ds.vehicleNo], ["Transporter", ds.transporter], ["LR no.", ds.lrNo], ["Challan", ds.challanNo],
                ["Invoice", [ds.invoiceNo, ds.invoiceDate && fmtDate(ds.invoiceDate)].filter(Boolean).join(" · ") || null],
                ["E-Way Bill", ewb ? <Link key="e" href={`/operations/eway-bills/${ewb.id}`} className="font-bold text-accent hover:underline">{ewb.ewbNo ?? "Uploaded document"}</Link> : null],
                ["Delivery address", ds.deliveryAddress], ["Remarks", ds.remarks],
              ]} />
            </CardBody>
          </Card>
          <Attachments entityType="DISPATCH" entityId={ds.id} defaultDocType="INVOICE" title="Invoice, LR & weighbridge slips" />
          {!open && <Card className="p-5 text-[13px]"><Scale className="mb-2 h-4 w-4 text-accent" />Need to take material back? Record a <Link href="/operations/returns/new" className="font-bold text-accent underline">customer return</Link>.</Card>}
        </div>
      </div>
    </>
  );
}
