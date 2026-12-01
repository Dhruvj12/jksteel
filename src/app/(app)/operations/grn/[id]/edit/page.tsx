import { notFound, redirect } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { saveGrnAction } from "../../../actions";
import { grnHeader, GRN_LINES } from "../../grn-form";

export const metadata = { title: "Edit GRN" };
const s = (v: unknown) => (v === null || v === undefined ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));

export default async function EditGRN({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission("inward.create");
  const { id } = await params;
  const g = await db.gRN.findUnique({ where: { id }, include: { supplier: true, purchaseOrder: { include: { supplier: true } }, items: { include: { product: true } } } });
  if (!g) notFound();
  if (g.status !== "DRAFT") redirect(`/operations/grn/${id}`);
  const initial = {
    inwardType: g.inwardType, warehouseId: g.warehouseId, receivedAt: s(g.receivedAt), supplierId: s(g.supplierId), supplierId__label: g.supplier?.name,
    purchaseOrderId: s(g.purchaseOrderId), purchaseOrderId__label: g.purchaseOrder ? `${g.purchaseOrder.poNo} · ${g.purchaseOrder.supplier.name}` : undefined,
    invoiceNo: s(g.invoiceNo), invoiceDate: s(g.invoiceDate), challanNo: s(g.challanNo), vehicleNo: s(g.vehicleNo), transporter: s(g.transporter), ewayBillNo: s(g.ewayBillNo), remarks: s(g.remarks),
    items: g.items.map((i) => ({
      purchaseOrderItemId: s(i.purchaseOrderItemId), productId: i.productId, productId__label: i.product.name, coilNo: s(i.coilNo), supplierCoilNo: s(i.supplierCoilNo), heatNo: s(i.heatNo),
      grade: s(i.grade), thicknessMm: s(i.thicknessMm), widthMm: s(i.widthMm), coating: s(i.coating), invoiceWeightKg: s(i.invoiceWeightKg), actualWeightKg: s(i.actualWeightKg),
      costPerKg: s(i.costPerKg), locationId: s(i.locationId), qualityStatus: i.qualityStatus, millId: s(i.millId), batchNo: s(i.batchNo), remarks: s(i.remarks),
    })),
  };
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Goods Receipt Notes", href: "/operations/grn" }, { label: g.grnNo, href: `/operations/grn/${id}` }, { label: "Edit" }]} title={`Edit ${g.grnNo}`} />
      <DocForm header={await grnHeader()} lines={GRN_LINES} initial={initial} cols={4} headerTitle="Receipt details"
        action={async (v) => { "use server"; return saveGrnAction(v, id); }}
        submitLabel="Save draft" redirectTo={`/operations/grn/${id}`} cancelHref={`/operations/grn/${id}`} />
    </>
  );
}
