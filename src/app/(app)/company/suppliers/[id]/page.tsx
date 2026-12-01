import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, Weight, Table, THead, TH, TR, TD, LinkButton, STAT_GROUP, Stat, Badge } from "@/components/ui";
import { EntityFormButton } from "@/components/client/entity-form";
import { Attachments } from "@/components/attachments";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { fmtDate, fmtMt, cn } from "@/lib/utils";
import { saveSupplierAction } from "../../actions";
import { SUPPLIER_FIELDS, formValues } from "../../fields";

export default async function SupplierDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("parties.view");
  const { id } = await params;
  const s = await db.supplier.findUnique({
    where: { id },
    include: {
      mills: { include: { mill: true } },
      purchaseOrders: { orderBy: { createdAt: "desc" }, take: 12, include: { items: { select: { orderedWeightKg: true, receivedWeightKg: true } } } },
      grns: { where: { status: "CONFIRMED" }, orderBy: { receivedAt: "desc" }, take: 10, include: { items: { select: { actualWeightKg: true } } } },
    },
  });
  if (!s) notFound();
  const can = (p: string) => user.permissions.has(p);
  const [mills, onHand, openPOs] = await Promise.all([
    db.mill.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" } }),
    db.inventoryCoil.aggregate({ where: { supplierId: id, status: { in: ON_HAND_STATUSES } }, _sum: { currentWeightKg: true }, _count: true }),
    db.purchaseOrder.count({ where: { supplierId: id, status: { in: ["APPROVED", "ORDERED", "PARTIALLY_RECEIVED"] } } }),
  ]);
  const fields = [...SUPPLIER_FIELDS];
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Suppliers", href: "/company/suppliers" }, { label: s.name }]}
        title={<span className="flex flex-wrap items-center gap-3">{s.name} <StatusBadge status={s.status} /></span>}
        description={[s.code, s.gstin && `GSTIN ${s.gstin}`, s.city].filter(Boolean).join(" · ")}
        actions={<>
          {can("parties.manage") && <EntityFormButton title={`Edit ${s.name}`} label="Edit" icon="edit" cols={3} fields={fields} initial={formValues(s, fields.map((f) => f.name))} action={async (v) => { "use server"; return saveSupplierAction(v, id); }} />}
          {can("purchase.manage") && <LinkButton href="/orders/purchase/new" variant="primary"><Plus className="h-4 w-4" /> New purchase order</LinkButton>}
        </>}
      />
      <div className={cn(STAT_GROUP, "md:grid-cols-3")}>
        <Stat label="Open purchase orders" value={openPOs} href={`/orders/purchase?supplier=${id}&status=open`} />
        <Stat label="Their stock on hand" value={fmtMt(Number(onHand._sum.currentWeightKg ?? 0))} sub={`${onHand._count} coil(s)`} href={`/inventory/coils?supplier=${id}`} />
        <Stat label="Mills" value={s.mills.length} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Recent purchase orders" />
            {s.purchaseOrders.length === 0 ? <CardBody className="text-[13.5px]">No purchase orders yet.</CardBody> : (
              <Table>
                <THead><tr><TH>PO</TH><TH>Date</TH><TH align="right">Ordered</TH><TH align="right">Received</TH><TH>Status</TH></tr></THead>
                <tbody>{s.purchaseOrders.map((po) => (
                  <TR key={po.id}>
                    <TD><Link href={`/orders/purchase/${po.id}`} className="font-bold text-accent hover:underline">{po.poNo}</Link></TD>
                    <TD>{fmtDate(po.orderDate)}</TD>
                    <TD align="right"><Weight kg={po.items.reduce((a, i) => a + Number(i.orderedWeightKg), 0)} /></TD>
                    <TD align="right"><Weight kg={po.items.reduce((a, i) => a + Number(i.receivedWeightKg), 0)} /></TD>
                    <TD><StatusBadge status={po.status} /></TD>
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Recent receipts" />
            {s.grns.length === 0 ? <CardBody className="text-[13.5px]">Nothing received yet.</CardBody> : (
              <Table>
                <THead><tr><TH>GRN</TH><TH>Received</TH><TH>Invoice</TH><TH align="right">Coils</TH><TH align="right">Weight</TH></tr></THead>
                <tbody>{s.grns.map((g) => (
                  <TR key={g.id}>
                    <TD><Link href={`/operations/grn/${g.id}`} className="font-bold text-accent hover:underline">{g.grnNo}</Link></TD>
                    <TD>{fmtDate(g.receivedAt)}</TD><TD>{g.invoiceNo ?? "—"}</TD><TD align="right">{g.items.length}</TD>
                    <TD align="right"><Weight kg={g.items.reduce((a, i) => a + Number(i.actualWeightKg), 0)} /></TD>
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Contact & terms" />
            <CardBody><KV cols={1} items={[["Contact person", s.contactPerson], ["Phone", s.phone], ["Email", s.email], ["Payment terms", s.paymentTerms], ["Address", [s.address, s.city, s.state, s.country].filter(Boolean).join(", ")], ["Supplies", s.productsNote], ["Notes", s.notes]]} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Mills they supply from" actions={can("parties.manage") && mills.length > 0 && (
              <EntityFormButton title="Mills" description="Tick the mills this supplier brings material from." label="Change" size="sm" icon="edit" variant="ghost"
                fields={mills.map((m) => ({ name: m.id, label: m.name, type: "checkbox" as const }))}
                initial={Object.fromEntries(mills.map((m) => [m.id, s.mills.some((x) => x.millId === m.id)]))}
                action={async (v) => { "use server"; return saveSupplierAction({ ...formValues(s, SUPPLIER_FIELDS.map((f) => f.name)), millIds: Object.entries(v).filter(([, on]) => on).map(([k]) => k) }, id); }} />
            )} />
            <CardBody className="flex flex-wrap gap-1.5">{s.mills.length ? s.mills.map((m) => <Badge key={m.millId} tone="accent">{m.mill.name}</Badge>) : <span className="text-[13.5px]">None recorded. {mills.length === 0 && <Link href="/company/mills" className="font-bold text-accent underline">Add mills</Link>}</span>}</CardBody>
          </Card>
          <Attachments entityType="SUPPLIER" entityId={s.id} />
        </div>
      </div>
    </>
  );
}
