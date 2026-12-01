import { notFound, redirect } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { saveSalesOrderAction } from "../../../actions";
import { SO_LINES, linesToRows } from "../../../lines";
import { soHeader } from "../../so-header";

export const metadata = { title: "Edit sales order" };
const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : "");

export default async function EditSO({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission("sales.manage");
  const { id } = await params;
  const so = await db.salesOrder.findUnique({ where: { id }, include: { customer: true, items: { include: { product: true } } } });
  if (!so) notFound();
  if (!["DRAFT", "PENDING_APPROVAL"].includes(so.status)) redirect(`/orders/sales/${id}`);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Sales Orders", href: "/orders/sales" }, { label: so.soNo, href: `/orders/sales/${id}` }, { label: "Edit" }]} title={`Edit ${so.soNo}`} />
      <DocForm
        header={await soHeader()} lines={SO_LINES}
        initial={{ customerId: so.customerId, customerId__label: so.customer.name, customerPoNo: so.customerPoNo ?? "", orderDate: d(so.orderDate), warehouseId: so.warehouseId ?? "", expectedDispatch: d(so.expectedDispatch), customerGstin: so.customerGstin ?? "", deliveryAddress: so.deliveryAddress ?? "", deliveryNotes: so.deliveryNotes ?? "", items: linesToRows(so.items) }}
        action={async (v) => { "use server"; return saveSalesOrderAction(v, id); }}
        submitLabel="Save changes" redirectTo={`/orders/sales/${id}`} cancelHref={`/orders/sales/${id}`}
      />
    </>
  );
}
