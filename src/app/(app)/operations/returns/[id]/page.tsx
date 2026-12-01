import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, Weight, Table, THead, TH, TR, TD, Notice } from "@/components/ui";
import { Attachments } from "@/components/attachments";
import { fmtDateTime } from "@/lib/utils";
import { InspectReturn } from "./inspect";

export default async function ReturnDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("returns.view");
  const { id } = await params;
  const r = await db.return.findUnique({ where: { id }, include: { customer: true, supplier: true, items: { include: { coil: { include: { product: true } } } } } });
  if (!r) notFound();
  const isCustomer = r.type === "CUSTOMER_RETURN";
  const awaiting = isCustomer && r.status === "RECEIVED";
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Returns", href: "/operations/returns" }, { label: r.returnNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{r.returnNo} <StatusBadge status={awaiting ? "PENDING_INSPECTION" : r.status} /></span>}
        description={`${isCustomer ? "From customer" : "To supplier"} ${r.customer?.name ?? r.supplier?.name ?? ""} · ${fmtDateTime(r.createdAt)}`}
        actions={awaiting && user.permissions.has("returns.manage") && <InspectReturn returnId={id} items={r.items.map((i) => ({ id: i.id, coilNo: i.coil.coilNo, weightKg: Number(i.weightKg) }))} />}
      />
      {awaiting && <Notice tone="warn" className="mb-6" title="Awaiting inspection">These coils are on hold and cannot be sold until the inspection is recorded.</Notice>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Coils" />
          <Table>
            <THead><tr><TH>Coil</TH><TH>Product</TH><TH align="right">Weight</TH>{isCustomer && <TH>Inspection</TH>}<TH>Coil status now</TH></tr></THead>
            <tbody>{r.items.map((i) => (
              <TR key={i.id}>
                <TD mono><Link href={`/inventory/coils/${i.coilId}`} className="text-accent hover:underline">{i.coil.coilNo}</Link></TD>
                <TD className="font-semibold">{i.coil.product.name}</TD>
                <TD align="right" className="font-bold"><Weight kg={Number(i.weightKg)} /></TD>
                {isCustomer && <TD>{i.condition ? <span><StatusBadge status={i.condition === "GOOD" ? "OK" : i.condition === "DAMAGED" ? "DAMAGED" : "REJECTED"} />{i.inspectionNote && <span className="ml-2 text-[12px]">{i.inspectionNote}</span>}</span> : <span className="text-muted">Pending</span>}</TD>}
                <TD><StatusBadge status={i.coil.status} /></TD>
              </TR>
            ))}</tbody>
          </Table>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody><KV cols={1} items={[
              [isCustomer ? "Customer" : "Supplier", r.customer ? <Link key="c" href={`/company/customers/${r.customer.id}`} className="font-bold text-accent hover:underline">{r.customer.name}</Link> : r.supplier ? <Link key="s" href={`/company/suppliers/${r.supplier.id}`} className="font-bold text-accent hover:underline">{r.supplier.name}</Link> : null],
              ["Reason", r.reason], ["Vehicle", r.vehicleNo], ["Document ref.", r.documentRef], ["Remarks", r.remarks],
            ]} /></CardBody>
          </Card>
          <Attachments entityType="RETURN" entityId={r.id} title="Photos & documents" defaultDocType="PHOTO" />
        </div>
      </div>
    </>
  );
}
