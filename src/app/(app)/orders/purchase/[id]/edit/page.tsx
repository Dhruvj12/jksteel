import { notFound, redirect } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { savePurchaseOrderAction } from "../../../actions";
import { PO_LINES, linesToRows } from "../../../lines";
import { poHeader } from "../../po-header";

export const metadata = { title: "Edit purchase order" };
const d = (x: Date | null) => (x ? x.toISOString().slice(0, 10) : "");

export default async function EditPO({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission("purchase.manage");
  const { id } = await params;
  const po = await db.purchaseOrder.findUnique({ where: { id }, include: { supplier: true, items: { include: { product: true } } } });
  if (!po) notFound();
  if (!["DRAFT", "PENDING_APPROVAL"].includes(po.status)) redirect(`/orders/purchase/${id}`);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Purchase Orders", href: "/orders/purchase" }, { label: po.poNo, href: `/orders/purchase/${id}` }, { label: "Edit" }]} title={`Edit ${po.poNo}`} />
      <DocForm
        header={await poHeader()} lines={PO_LINES}
        initial={{ supplierId: po.supplierId, supplierId__label: po.supplier.name, orderDate: d(po.orderDate), expectedDate: d(po.expectedDate), warehouseId: po.warehouseId ?? "", supplierRef: po.supplierRef ?? "", remarks: po.remarks ?? "", items: linesToRows(po.items) }}
        action={async (v) => { "use server"; return savePurchaseOrderAction(v, id); }}
        submitLabel="Save changes" redirectTo={`/orders/purchase/${id}`} cancelHref={`/orders/purchase/${id}`}
      />
    </>
  );
}
