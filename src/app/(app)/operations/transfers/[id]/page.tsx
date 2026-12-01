import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, StatusStepper, Weight, Table, THead, TH, TR, TD } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { fmtDateTime, fmtNum } from "@/lib/utils";
import { dispatchTransferAction, receiveTransferAction, cancelTransferAction } from "../../actions";

export default async function TransferDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("transfers.view");
  const { id } = await params;
  const t = await db.stockTransfer.findUnique({ where: { id }, include: { fromWarehouse: true, toWarehouse: true, items: { include: { coil: { include: { product: true } } } } } });
  if (!t) notFound();
  const can = user.permissions.has("transfers.manage");
  const locIds = t.items.flatMap((i) => [i.fromLocationId, i.toLocationId]).filter(Boolean) as string[];
  const locs = new Map((await db.location.findMany({ where: { id: { in: locIds } } })).map((l) => [l.id, l.code]));
  const total = t.items.reduce((s, i) => s + Number(i.weightKg), 0);
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Stock Transfers", href: "/operations/transfers" }, { label: t.transferNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{t.transferNo} <StatusBadge status={t.status} /></span>}
        description={`${t.fromWarehouse.name} → ${t.toWarehouse.name} · ${t.items.length} coil(s) · ${total.toLocaleString("en-IN")} kg`}
        actions={can && <>
          {["REQUESTED", "IN_TRANSIT"].includes(t.status) && <ConfirmAction variant="ghost" tone="danger" label="Cancel transfer" title={`Cancel ${t.transferNo}?`} description={t.status === "IN_TRANSIT" ? "The coils return to the source warehouse's stock." : "Nothing has moved yet."} reason={{ label: "Reason", required: true }} confirmLabel="Cancel transfer" action={async (r) => { "use server"; return cancelTransferAction(id, r); }} />}
          {t.status === "REQUESTED" && <ConfirmAction variant="primary" label="Dispatch (in transit)" title="Send the coils?" description={`The coils are marked In transit. They stay counted at ${t.fromWarehouse.name} until received.`} action={async () => { "use server"; return dispatchTransferAction(id); }} />}
          {t.status === "IN_TRANSIT" && <ConfirmAction variant="primary" label="Receive at destination" title={`Receive at ${t.toWarehouse.name}?`} description="Confirms the coils arrived. They move into the destination's stock." action={async () => { "use server"; return receiveTransferAction(id); }} />}
        </>}
      />
      <Card className="mb-6 px-6 py-4">
        <StatusStepper current={t.status} cancelled={t.status === "CANCELLED"} steps={[{ key: "REQUESTED", label: "Requested" }, { key: "IN_TRANSIT", label: "In transit" }, { key: "COMPLETED", label: "Received" }]} />
      </Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Coils" />
          <Table>
            <THead><tr><TH>Coil</TH><TH>Product / spec</TH><TH align="right">Weight</TH><TH>From location</TH><TH>To location</TH><TH>Coil status</TH></tr></THead>
            <tbody>{t.items.map((i) => (
              <TR key={i.id}>
                <TD mono><Link href={`/inventory/coils/${i.coilId}`} className="text-accent hover:underline">{i.coil.coilNo}</Link></TD>
                <TD><span className="font-semibold">{i.coil.product.name}</span><div className="text-[12px] text-muted">{[i.coil.grade, `${fmtNum(i.coil.thicknessMm, 3)} × ${fmtNum(i.coil.widthMm)}`].filter(Boolean).join(" · ")}</div></TD>
                <TD align="right" className="font-bold"><Weight kg={Number(i.weightKg)} /></TD>
                <TD>{i.fromLocationId ? locs.get(i.fromLocationId) : "—"}</TD><TD>{i.toLocationId ? locs.get(i.toLocationId) : "—"}</TD>
                <TD><StatusBadge status={i.coil.status} /></TD>
              </TR>
            ))}</tbody>
          </Table>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody><KV cols={1} items={[["Vehicle", t.vehicleNo], ["Requested", fmtDateTime(t.createdAt)], ["Dispatched", t.dispatchedAt ? fmtDateTime(t.dispatchedAt) : null], ["Received", t.receivedAt ? fmtDateTime(t.receivedAt) : null], ["Remarks", t.remarks]]} /></CardBody>
          </Card>
          <Attachments entityType="TRANSFER" entityId={t.id} />
        </div>
      </div>
    </>
  );
}
