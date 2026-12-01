import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Printer } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, Weight, Table, THead, TH, TR, TD, LinkButton, Notice, STAT_GROUP, Stat } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { fmtDate, fmtNum, fmtInr, titleCase, cn } from "@/lib/utils";
import { confirmGrnAction, cancelGrnAction } from "../../actions";

export default async function GRNDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("inward.view");
  const { id } = await params;
  const g = await db.gRN.findUnique({
    where: { id },
    include: { supplier: true, warehouse: true, purchaseOrder: true, items: { include: { product: true, coil: true } } },
  });
  if (!g) notFound();
  const can = (p: string) => user.permissions.has(p);
  const locIds = g.items.map((i) => i.locationId).filter(Boolean) as string[];
  const locs = new Map((await db.location.findMany({ where: { id: { in: locIds } } })).map((l) => [l.id, l.code]));
  const total = g.items.reduce((s, i) => s + Number(i.actualWeightKg), 0);
  const invoiceKg = g.items.reduce((s, i) => s + Number(i.invoiceWeightKg ?? 0), 0);
  const diff = invoiceKg ? total - invoiceKg : 0;
  const draft = g.status === "DRAFT";
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Goods Receipt Notes", href: "/operations/grn" }, { label: g.grnNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{g.grnNo} <StatusBadge status={g.status} /></span>}
        description={`${titleCase(g.inwardType)} · ${g.warehouse.name} · ${fmtDate(g.receivedAt)}`}
        actions={<>
          {draft && can("inward.create") && <ConfirmAction variant="ghost" tone="danger" label="Cancel draft" title={`Cancel ${g.grnNo}?`} description="Nothing has entered stock yet, so this simply discards the draft." confirmLabel="Cancel draft" action={async () => { "use server"; return cancelGrnAction(id); }} />}
          {draft && can("inward.create") && <LinkButton href={`/operations/grn/${id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
          {!draft && g.status === "CONFIRMED" && <LinkButton href={`/inventory/labels?grn=${id}`} target="_blank"><Printer className="h-4 w-4" /> Print coil labels</LinkButton>}
          {draft && can("inward.confirm") && (
            <ConfirmAction variant="primary" label="Confirm & add to stock" title={`Confirm ${g.grnNo}?`} confirmLabel="Confirm receipt"
              description={<>This creates <b>{g.items.length} coil(s)</b> totalling <b>{total.toLocaleString("en-IN")} kg</b> in {g.warehouse.name}. Confirmed receipts cannot be edited; later corrections are made with stock adjustments.</>}
              action={async () => { "use server"; return confirmGrnAction(id); }} />
          )}
        </>}
      />
      {draft && <Notice tone="warn" className="mb-6" title="Draft — not in stock yet">Check the weights and specifications below, then press <b>Confirm &amp; add to stock</b>.</Notice>}
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Coils" value={g.items.length} />
        <Stat label="Actual weight" value={<Weight kg={total} compact />} />
        <Stat label="Invoice weight" value={invoiceKg ? <Weight kg={invoiceKg} compact /> : "—"} />
        <Stat label="Difference" tone={Math.abs(diff) > total * 0.005 ? "warn" : undefined} value={invoiceKg ? `${diff > 0 ? "+" : ""}${diff.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg` : "—"} sub="Actual minus invoice" />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Coils" />
          <Table>
            <THead><tr><TH>Coil ID</TH><TH>Product</TH><TH>Spec</TH><TH>Heat / supplier no.</TH><TH align="right">Invoice</TH><TH align="right">Actual</TH>{can("inventory.cost") && <TH align="right">Cost/kg</TH>}<TH>Location</TH><TH>Quality</TH></tr></THead>
            <tbody>
              {g.items.map((i) => (
                <TR key={i.id}>
                  <TD mono>{i.coil ? <Link href={`/inventory/coils/${i.coil.id}`} className="text-accent hover:underline">{i.coil.coilNo}</Link> : i.coilNo ?? <span className="font-normal text-muted">Assigned on confirm</span>}</TD>
                  <TD className="font-semibold">{i.product.name}</TD>
                  <TD>{[i.grade, i.thicknessMm && `${fmtNum(i.thicknessMm, 3)} × ${fmtNum(i.widthMm)}`, i.coating].filter(Boolean).join(" · ") || "—"}</TD>
                  <TD>{[i.heatNo, i.supplierCoilNo].filter(Boolean).join(" / ") || "—"}</TD>
                  <TD align="right">{i.invoiceWeightKg ? <Weight kg={Number(i.invoiceWeightKg)} /> : "—"}</TD>
                  <TD align="right" className="font-bold"><Weight kg={Number(i.actualWeightKg)} /></TD>
                  {can("inventory.cost") && <TD align="right">{i.costPerKg ? fmtInr(i.costPerKg) : "—"}</TD>}
                  <TD>{i.locationId ? locs.get(i.locationId) : "—"}</TD>
                  <TD><StatusBadge status={i.qualityStatus} /></TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Receipt details" />
            <CardBody>
              <KV cols={1} items={[
                ["Supplier", g.supplier ? <Link key="s" href={`/company/suppliers/${g.supplier.id}`} className="font-bold text-accent hover:underline">{g.supplier.name}</Link> : null],
                ["Purchase order", g.purchaseOrder ? <Link key="p" href={`/orders/purchase/${g.purchaseOrder.id}`} className="font-bold text-accent hover:underline">{g.purchaseOrder.poNo}</Link> : null],
                ["Invoice", [g.invoiceNo, g.invoiceDate && fmtDate(g.invoiceDate)].filter(Boolean).join(" · ") || null],
                ["Challan", g.challanNo], ["Vehicle", g.vehicleNo], ["Transporter", g.transporter], ["E-Way Bill", g.ewayBillNo],
                ["Confirmed", g.confirmedAt ? fmtDate(g.confirmedAt) : null], ["Remarks", g.remarks],
              ]} />
            </CardBody>
          </Card>
          <Attachments entityType="GRN" entityId={g.id} defaultDocType="INVOICE" title="Invoice, MTC & photos" />
        </div>
      </div>
    </>
  );
}
