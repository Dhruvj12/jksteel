import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, PackagePlus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, StatusStepper, Weight, Table, THead, TH, TR, TD, LinkButton, Notice, STAT_GROUP, Stat } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { fmtDate, fmtInr, fmtNum, cn } from "@/lib/utils";
import { transitionPurchaseOrderAction } from "../../actions";

export default async function PODetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("purchase.view");
  const { id } = await params;
  const po = await db.purchaseOrder.findUnique({
    where: { id },
    include: { supplier: true, warehouse: true, items: { include: { product: true } }, grns: { include: { items: true }, orderBy: { createdAt: "desc" } } },
  });
  if (!po) notFound();
  const can = (p: string) => user.permissions.has(p);
  const ordered = po.items.reduce((s, i) => s + Number(i.orderedWeightKg), 0);
  const received = po.items.reduce((s, i) => s + Number(i.receivedWeightKg), 0);
  const value = po.items.reduce((s, i) => s + Number(i.orderedWeightKg) * Number(i.ratePerKg ?? 0), 0);
  const editable = ["DRAFT", "PENDING_APPROVAL"].includes(po.status);
  const receivable = ["APPROVED", "ORDERED", "PARTIALLY_RECEIVED"].includes(po.status);
  const act = (a: "submit" | "approve" | "order" | "cancel") => async (note?: string) => { "use server"; return transitionPurchaseOrderAction(id, a, note); };
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Purchase Orders", href: "/orders/purchase" }, { label: po.poNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{po.poNo} <StatusBadge status={po.status} /></span>}
        description={`${po.supplier.name} · ordered ${fmtDate(po.orderDate)}${po.expectedDate ? ` · expected ${fmtDate(po.expectedDate)}` : ""}`}
        actions={<>
          {editable && can("purchase.manage") && <ConfirmAction variant="ghost" tone="danger" label="Cancel PO" title={`Cancel ${po.poNo}?`} description="The order is kept for the record but can no longer be received." reason={{ label: "Reason" }} confirmLabel="Cancel PO" action={act("cancel")} />}
          {editable && can("purchase.manage") && <LinkButton href={`/orders/purchase/${id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
          {po.status === "DRAFT" && can("purchase.manage") && !can("purchase.approve") && <ConfirmAction variant="primary" label="Send for approval" title="Send for approval?" description="An approver will review and approve this purchase order." action={act("submit")} />}
          {editable && can("purchase.approve") && <ConfirmAction variant="primary" label="Approve" title={`Approve ${po.poNo}?`} description="Approved orders can be sent to the supplier and received." action={act("approve")} />}
          {po.status === "APPROVED" && can("purchase.manage") && <ConfirmAction variant="primary" label="Mark as ordered" title="Mark as ordered?" description="Confirms the supplier has received this order." action={act("order")} />}
          {receivable && can("inward.create") && <LinkButton href={`/operations/inward?po=${id}`} variant="primary"><PackagePlus className="h-4 w-4" /> Receive goods</LinkButton>}
        </>}
      />
      <Card className="mb-6 px-6 py-4">
        <StatusStepper current={po.status} cancelled={po.status === "CANCELLED"} steps={[
          { key: "DRAFT", label: "Draft" }, { key: "PENDING_APPROVAL", label: "Approval" }, { key: "APPROVED", label: "Approved" },
          { key: "ORDERED", label: "Ordered" }, { key: "PARTIALLY_RECEIVED", label: "Receiving" }, { key: "RECEIVED", label: "Received" },
        ]} />
      </Card>
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Ordered" value={<Weight kg={ordered} compact />} sub={`${po.items.length} line(s)`} />
        <Stat label="Received" value={<Weight kg={received} compact />} sub={ordered ? `${Math.round((received / ordered) * 100)}% of order` : undefined} />
        <Stat label="Pending" value={<Weight kg={Math.max(0, ordered - received)} compact />} />
        {can("inventory.cost") && <Stat label="Order value" value={fmtInr(value)} sub="Before tax" />}
      </div>
      {po.status === "DRAFT" && <Notice tone="info" className="mb-6">This purchase order is a draft. {can("purchase.approve") ? "Approve it" : "Send it for approval"} before receiving goods against it.</Notice>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Order lines" />
            <Table>
              <THead><tr><TH>Product</TH><TH>Spec</TH><TH align="right">Ordered</TH><TH align="right">Received</TH><TH align="right">Pending</TH>{can("inventory.cost") && <TH align="right">Rate</TH>}</tr></THead>
              <tbody>
                {po.items.map((i) => {
                  const pend = Math.max(0, Number(i.orderedWeightKg) - Number(i.receivedWeightKg));
                  return (
                    <TR key={i.id}>
                      <TD><Link href={`/inventory/products/${i.productId}`} className="font-semibold hover:text-accent">{i.product.name}</Link></TD>
                      <TD>{[i.grade, i.thicknessMm && `${fmtNum(i.thicknessMm, 3)} × ${fmtNum(i.widthMm)}`, i.coating].filter(Boolean).join(" · ") || "—"}</TD>
                      <TD align="right"><Weight kg={Number(i.orderedWeightKg)} /></TD>
                      <TD align="right"><Weight kg={Number(i.receivedWeightKg)} /></TD>
                      <TD align="right" className="font-bold">{pend > 0 ? <Weight kg={pend} /> : <span className="text-ok">Done</span>}</TD>
                      {can("inventory.cost") && <TD align="right">{i.ratePerKg ? fmtInr(i.ratePerKg) : "—"}</TD>}
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardHeader title="Goods receipts" description="Each receipt adds coils to stock when confirmed" />
            {po.grns.length === 0 ? <CardBody className="text-[13.5px]">Nothing received yet.</CardBody> : (
              <Table>
                <THead><tr><TH>GRN</TH><TH>Received</TH><TH>Invoice</TH><TH align="right">Weight</TH><TH>Status</TH></tr></THead>
                <tbody>{po.grns.map((g) => (
                  <TR key={g.id}>
                    <TD><Link href={`/operations/grn/${g.id}`} className="font-bold text-accent hover:underline">{g.grnNo}</Link></TD>
                    <TD>{fmtDate(g.receivedAt)}</TD><TD>{g.invoiceNo ?? "—"}</TD>
                    <TD align="right"><Weight kg={g.items.reduce((s, x) => s + Number(x.actualWeightKg), 0)} /></TD>
                    <TD><StatusBadge status={g.status} /></TD>
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Details" />
            <CardBody>
              <KV cols={1} items={[
                ["Supplier", <Link key="s" href={`/company/suppliers/${po.supplierId}`} className="font-bold text-accent hover:underline">{po.supplier.name}</Link>],
                ["Supplier GSTIN", po.supplier.gstin], ["Supplier reference", po.supplierRef], ["Deliver to", po.warehouse?.name],
                ["Approved", po.approvedAt ? fmtDate(po.approvedAt) : null], ["Remarks", po.remarks],
              ]} />
            </CardBody>
          </Card>
          <Attachments entityType="PO" entityId={po.id} defaultDocType="PO" />
        </div>
      </div>
    </>
  );
}
