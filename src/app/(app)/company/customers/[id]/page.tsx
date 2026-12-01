import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, Weight, Table, THead, TH, TR, TD, LinkButton, STAT_GROUP, Stat, Badge } from "@/components/ui";
import { EntityFormButton } from "@/components/client/entity-form";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { OPEN_SO_STATUSES } from "@/server/services/sales";
import { fmtDate, fmtMt, cn } from "@/lib/utils";
import { saveCustomerAction, saveAddressAction, deleteAddressAction } from "../../actions";
import { CUSTOMER_FIELDS, ADDRESS_FIELDS, formValues } from "../../fields";

export default async function CustomerDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("parties.view");
  const { id } = await params;
  const c = await db.customer.findUnique({
    where: { id },
    include: {
      addresses: { orderBy: [{ isDefault: "desc" }, { label: "asc" }] },
      salesOrders: { orderBy: { createdAt: "desc" }, take: 15, include: { items: { select: { orderedWeightKg: true, dispatchedWeightKg: true } } } },
      dispatches: { where: { status: "CONFIRMED" }, orderBy: { confirmedAt: "desc" }, take: 10, include: { items: { select: { actualWeightKg: true, plannedWeightKg: true } } } },
    },
  });
  if (!c) notFound();
  const can = (p: string) => user.permissions.has(p);
  const [openOrders, shipped] = await Promise.all([
    db.salesOrder.count({ where: { customerId: id, status: { in: OPEN_SO_STATUSES } } }),
    db.dispatchItem.aggregate({ where: { dispatch: { customerId: id, status: "CONFIRMED", confirmedAt: { gte: new Date(Date.now() - 365 * 86400000) } } }, _sum: { actualWeightKg: true } }),
  ]);
  const manage = can("parties.manage");
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Customers", href: "/company/customers" }, { label: c.name }]}
        title={<span className="flex flex-wrap items-center gap-3">{c.name} <StatusBadge status={c.status} /></span>}
        description={[c.code, c.gstin && `GSTIN ${c.gstin}`, c.state].filter(Boolean).join(" · ")}
        actions={<>
          {manage && <EntityFormButton title={`Edit ${c.name}`} label="Edit" icon="edit" cols={3} fields={CUSTOMER_FIELDS} initial={formValues(c, CUSTOMER_FIELDS.map((f) => f.name))} action={async (v) => { "use server"; return saveCustomerAction(v, id); }} />}
          {can("sales.manage") && <LinkButton href="/orders/sales/new" variant="primary"><Plus className="h-4 w-4" /> New sales order</LinkButton>}
        </>}
      />
      <div className={cn(STAT_GROUP, "md:grid-cols-3")}>
        <Stat label="Open orders" value={openOrders} href={`/orders/sales?customer=${id}&status=open`} />
        <Stat label="Supplied, last 12 months" value={fmtMt(Number(shipped._sum.actualWeightKg ?? 0))} />
        <Stat label="Delivery addresses" value={c.addresses.length} />
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Recent sales orders" actions={<Link href={`/orders/sales?customer=${id}`} className="text-[13px] font-bold text-accent hover:underline">All orders →</Link>} />
            {c.salesOrders.length === 0 ? <CardBody className="text-[13.5px]">No orders yet.</CardBody> : (
              <Table>
                <THead><tr><TH>SO</TH><TH>Date</TH><TH>Their PO</TH><TH align="right">Ordered</TH><TH align="right">Dispatched</TH><TH>Status</TH></tr></THead>
                <tbody>{c.salesOrders.map((s) => (
                  <TR key={s.id}>
                    <TD><Link href={`/orders/sales/${s.id}`} className="font-bold text-accent hover:underline">{s.soNo}</Link></TD>
                    <TD>{fmtDate(s.orderDate)}</TD><TD>{s.customerPoNo ?? "—"}</TD>
                    <TD align="right"><Weight kg={s.items.reduce((a, i) => a + Number(i.orderedWeightKg), 0)} /></TD>
                    <TD align="right"><Weight kg={s.items.reduce((a, i) => a + Number(i.dispatchedWeightKg), 0)} /></TD>
                    <TD><StatusBadge status={s.status} /></TD>
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Recent dispatches" />
            {c.dispatches.length === 0 ? <CardBody className="text-[13.5px]">Nothing dispatched yet.</CardBody> : (
              <Table>
                <THead><tr><TH>Dispatch</TH><TH>Confirmed</TH><TH>Invoice</TH><TH>Vehicle</TH><TH align="right">Weight</TH></tr></THead>
                <tbody>{c.dispatches.map((d) => (
                  <TR key={d.id}>
                    <TD><Link href={`/operations/dispatches/${d.id}`} className="font-bold text-accent hover:underline">{d.dispatchNo}</Link></TD>
                    <TD>{fmtDate(d.confirmedAt)}</TD><TD>{d.invoiceNo ?? "—"}</TD><TD>{d.vehicleNo ?? "—"}</TD>
                    <TD align="right"><Weight kg={d.items.reduce((a, i) => a + Number(i.actualWeightKg ?? i.plannedWeightKg), 0)} /></TD>
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Contact & terms" />
            <CardBody><KV cols={1} items={[["Contact person", c.contactPerson], ["Phone", c.phone], ["Email", c.email], ["Payment terms", c.paymentTerms], ["Billing address", c.billingAddress], ["Notes", c.notes]]} /></CardBody>
          </Card>
          <Card>
            <CardHeader title="Delivery addresses" actions={manage && <EntityFormButton title="Add delivery address" label="Add" size="sm" fields={ADDRESS_FIELDS} initial={{ isDefault: c.addresses.length === 0 }} action={async (v) => { "use server"; return saveAddressAction(id, v); }} />} />
            {c.addresses.length === 0 ? <CardBody className="text-[13.5px]">Only the billing address is on file.</CardBody> : (
              <ul className="divide-y divide-line">{c.addresses.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-3 px-6 py-3.5">
                  <div className="min-w-0 text-[13.5px]">
                    <div className="flex items-center gap-2 font-bold">{a.label}{a.isDefault && <Badge tone="accent">Default</Badge>}</div>
                    <div className="mt-0.5 whitespace-pre-line">{a.address}</div>
                    <div className="text-[12.5px] text-muted">{[a.city, a.state, a.pincode, a.gstin && `GSTIN ${a.gstin}`].filter(Boolean).join(" · ")}</div>
                  </div>
                  {manage && <div className="flex shrink-0">
                    <EntityFormButton title={`Edit ${a.label}`} icon="edit" size="sm" variant="ghost" fields={ADDRESS_FIELDS} initial={formValues(a, ADDRESS_FIELDS.map((f) => f.name))} action={async (v) => { "use server"; return saveAddressAction(id, v, a.id); }} />
                    <ConfirmAction size="sm" variant="ghost" tone="danger" label={<Trash2 className="h-3.5 w-3.5" />} title={`Remove ${a.label}?`} confirmLabel="Remove" action={async () => { "use server"; return deleteAddressAction(a.id); }} />
                  </div>}
                </li>
              ))}</ul>
            )}
          </Card>
          <Attachments entityType="CUSTOMER" entityId={c.id} />
        </div>
      </div>
    </>
  );
}
