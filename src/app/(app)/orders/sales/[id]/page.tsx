import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, Truck } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, StatusStepper, Weight, Table, THead, TH, TR, TD, LinkButton, Notice, STAT_GROUP, Stat } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { Attachments } from "@/components/attachments";
import { fmtDate, fmtInr, fmtNum, cn } from "@/lib/utils";
import { transitionSalesOrderAction } from "../../actions";
import { OPEN_SO_STATUSES } from "@/server/services/sales";
import { ReservationRowActions } from "../../../inventory/reservations/row-actions";
import { AllocateLine } from "./allocate";

export default async function SODetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("sales.view");
  const { id } = await params;
  const so = await db.salesOrder.findUnique({
    where: { id },
    include: {
      customer: true, warehouse: true,
      items: { include: { product: true, reservations: { where: { status: "ACTIVE" } } } },
      reservations: { where: { status: "ACTIVE" }, include: { coil: { include: { warehouse: true } } }, orderBy: { reservedAt: "desc" } },
      dispatches: { include: { items: true, ewayBill: true }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!so) notFound();
  const can = (p: string) => user.permissions.has(p);
  const items = so.items;
  const sum = (f: (i: (typeof items)[number]) => number) => items.reduce((s, i) => s + f(i), 0);
  const ordered = sum((i) => Number(i.orderedWeightKg));
  const dispatched = sum((i) => Number(i.dispatchedWeightKg));
  const reserved = so.reservations.reduce((s, r) => s + Number(r.weightKg), 0);
  const editable = ["DRAFT", "PENDING_APPROVAL"].includes(so.status);
  const allocatable = OPEN_SO_STATUSES.includes(so.status);
  const act = (a: "submit" | "confirm" | "cancel" | "complete") => async (note?: string) => { "use server"; return transitionSalesOrderAction(id, a, note); };
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Sales Orders", href: "/orders/sales" }, { label: so.soNo }]}
        title={<span className="flex flex-wrap items-center gap-3">{so.soNo} <StatusBadge status={so.status} /></span>}
        description={`${so.customer.name}${so.customerPoNo ? ` · their PO ${so.customerPoNo}` : ""} · ordered ${fmtDate(so.orderDate)}`}
        actions={<>
          {(editable || (allocatable && dispatched === 0)) && can("sales.manage") && <ConfirmAction variant="ghost" tone="danger" label="Cancel order" title={`Cancel ${so.soNo}?`} description="Any reserved stock is released back to available." reason={{ label: "Reason", required: true }} confirmLabel="Cancel order" action={act("cancel")} />}
          {["PARTIALLY_DISPATCHED", "DISPATCHED"].includes(so.status) && can("sales.manage") && <ConfirmAction label="Close order" title="Close this order?" description="Marks it complete. Use this to short-close an order the customer no longer needs in full." action={act("complete")} />}
          {editable && can("sales.manage") && <LinkButton href={`/orders/sales/${id}/edit`}><Pencil className="h-4 w-4" /> Edit</LinkButton>}
          {so.status === "DRAFT" && can("sales.manage") && !can("sales.approve") && <ConfirmAction variant="primary" label="Send for approval" title="Send for approval?" action={act("submit")} />}
          {editable && can("sales.approve") && <ConfirmAction variant="primary" label="Confirm order" title={`Confirm ${so.soNo}?`} description="Confirmed orders can have coils reserved and dispatched." action={act("confirm")} />}
          {allocatable && can("dispatch.create") && <LinkButton href={`/operations/dispatches/new?so=${id}`} variant="primary"><Truck className="h-4 w-4" /> Create dispatch</LinkButton>}
        </>}
      />
      <Card className="mb-6 px-6 py-4">
        <StatusStepper current={so.status} cancelled={so.status === "CANCELLED"} steps={[
          { key: ["DRAFT", "PENDING_APPROVAL"], label: "Draft" }, { key: ["CONFIRMED", "PENDING_ALLOCATION"], label: "Confirmed" },
          { key: ["PARTIALLY_ALLOCATED", "ALLOCATED"], label: "Stock reserved" }, { key: "PARTIALLY_DISPATCHED", label: "Dispatching" },
          { key: "DISPATCHED", label: "Dispatched" }, { key: "COMPLETED", label: "Closed" },
        ]} />
      </Card>
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Ordered" value={<Weight kg={ordered} compact />} sub={`${so.items.length} line(s)`} />
        <Stat label="Reserved" value={<Weight kg={reserved} compact />} sub={`${so.reservations.length} coil(s) held`} />
        <Stat label="Dispatched" value={<Weight kg={dispatched} compact />} sub={ordered ? `${Math.round((dispatched / ordered) * 100)}% of order` : undefined} />
        <Stat label="Still to supply" value={<Weight kg={Math.max(0, ordered - dispatched)} compact />} />
      </div>
      {editable && <Notice tone="info" className="mb-6">Confirm this order before reserving stock or dispatching.</Notice>}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          <Card>
            <CardHeader title="Order lines" description={allocatable ? "Reserve coils line by line; reserved weight cannot be sold to anyone else" : undefined} />
            <Table>
              <THead><tr><TH>Product</TH><TH>Spec</TH><TH align="right">Ordered</TH><TH align="right">Reserved</TH><TH align="right">Dispatched</TH><TH align="right">Open</TH>{allocatable && can("reservations.manage") && <TH />}</tr></THead>
              <tbody>
                {so.items.map((i) => {
                  const res = i.reservations.reduce((s, r) => s + Number(r.weightKg), 0);
                  const open = Math.max(0, Number(i.orderedWeightKg) - Number(i.dispatchedWeightKg) - res);
                  const spec = [i.grade, i.thicknessMm && `${fmtNum(i.thicknessMm, 3)} × ${fmtNum(i.widthMm)}`, i.coating].filter(Boolean).join(" · ");
                  return (
                    <TR key={i.id}>
                      <TD><Link href={`/inventory/products/${i.productId}`} className="font-semibold hover:text-accent">{i.product.name}</Link>{can("inventory.cost") && i.ratePerKg && <div className="text-[12px] text-muted">{fmtInr(i.ratePerKg)}/kg</div>}</TD>
                      <TD>{spec || "—"}</TD>
                      <TD align="right"><Weight kg={Number(i.orderedWeightKg)} /></TD>
                      <TD align="right"><Weight kg={res} /></TD>
                      <TD align="right"><Weight kg={Number(i.dispatchedWeightKg)} /></TD>
                      <TD align="right" className="font-bold">{open > 0 ? <Weight kg={open} /> : <span className="text-ok">Covered</span>}</TD>
                      {allocatable && can("reservations.manage") && <TD align="right">{open > 0 && <AllocateLine soId={so.id} warehouseId={so.warehouseId} line={{ id: i.id, productId: i.productId, label: `${i.product.name}${spec ? ` · ${spec}` : ""}`, openKg: open }} />}</TD>}
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </Card>
          <Card>
            <CardHeader title="Reserved coils" description="Held for this order until dispatched or released" />
            {so.reservations.length === 0 ? <CardBody className="text-[13.5px]">No coils reserved yet.{allocatable && " Use Reserve on an order line above."}</CardBody> : (
              <Table>
                <THead><tr><TH>Coil</TH><TH>Warehouse</TH><TH align="right">Reserved</TH><TH>Since</TH>{can("reservations.manage") && <TH />}</tr></THead>
                <tbody>{so.reservations.map((r) => (
                  <TR key={r.id}>
                    <TD mono><Link href={`/inventory/coils/${r.coilId}`} className="text-accent hover:underline">{r.coil.coilNo}</Link></TD>
                    <TD>{r.coil.warehouse.name}</TD>
                    <TD align="right" className="font-bold"><Weight kg={Number(r.weightKg)} /></TD>
                    <TD>{fmtDate(r.reservedAt)}</TD>
                    {can("reservations.manage") && <TD><ReservationRowActions id={r.id} weightKg={Number(r.weightKg)} /></TD>}
                  </TR>
                ))}</tbody>
              </Table>
            )}
          </Card>
          <Card>
            <CardHeader title="Dispatches" />
            {so.dispatches.length === 0 ? <CardBody className="text-[13.5px]">Nothing dispatched yet.</CardBody> : (
              <Table>
                <THead><tr><TH>Dispatch</TH><TH>Date</TH><TH>Vehicle</TH><TH>E-Way Bill</TH><TH align="right">Weight</TH><TH>Status</TH></tr></THead>
                <tbody>{so.dispatches.map((d) => (
                  <TR key={d.id}>
                    <TD><Link href={`/operations/dispatches/${d.id}`} className="font-bold text-accent hover:underline">{d.dispatchNo}</Link></TD>
                    <TD>{fmtDate(d.dispatchDate)}</TD><TD>{d.vehicleNo ?? "—"}</TD><TD>{d.ewayBill?.ewbNo ?? "—"}</TD>
                    <TD align="right"><Weight kg={d.items.reduce((s, x) => s + Number(x.actualWeightKg ?? x.plannedWeightKg), 0)} /></TD>
                    <TD><StatusBadge status={d.status} /></TD>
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
                ["Customer", <Link key="c" href={`/company/customers/${so.customerId}`} className="font-bold text-accent hover:underline">{so.customer.name}</Link>],
                ["GSTIN", so.customerGstin], ["Supply from", so.warehouse?.name ?? "Any warehouse"], ["Promised dispatch", so.expectedDispatch ? fmtDate(so.expectedDispatch) : null],
                ["Delivery address", so.deliveryAddress], ["Delivery notes", so.deliveryNotes], ["Remarks", so.remarks],
              ]} />
            </CardBody>
          </Card>
          <Attachments entityType="SO" entityId={so.id} />
        </div>
      </div>
    </>
  );
}
