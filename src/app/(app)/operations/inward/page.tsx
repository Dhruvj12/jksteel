import Link from "next/link";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Notice } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { poItemsAsGrnRows } from "@/server/queries/docs";
import { saveGrnAction } from "../actions";
import { grnHeader, GRN_LINES } from "../grn/grn-form";

export const metadata = { title: "Record inward" };

export default async function Inward({ searchParams }: { searchParams: Promise<{ po?: string; type?: string }> }) {
  await requirePagePermission("inward.create");
  const { po: poId, type } = await searchParams;
  const initial: Record<string, unknown> = { inwardType: type === "OPENING_STOCK" ? "OPENING_STOCK" : "PURCHASE_RECEIPT", receivedAt: new Date().toISOString().slice(0, 10) };
  const [warehouses, po] = await Promise.all([
    db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    poId ? db.purchaseOrder.findUnique({ where: { id: poId }, include: { supplier: true } }) : null,
  ]);
  if (warehouses.length === 1) initial.warehouseId = warehouses[0].id;
  if (po) Object.assign(initial, { purchaseOrderId: po.id, purchaseOrderId__label: `${po.poNo} · ${po.supplier.name}`, supplierId: po.supplierId, supplierId__label: po.supplier.name, warehouseId: po.warehouseId ?? initial.warehouseId, items: await poItemsAsGrnRows(po.id) });
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Operations" }, { label: "Inward" }]}
        title="Record inward"
        description="Enter what arrived at the gate. This saves a draft goods receipt (GRN); the coils join stock only when the GRN is confirmed."
      />
      {warehouses.length === 0 && <Notice tone="warn" className="mb-6">Add a warehouse first in <Link href="/company/warehouses" className="font-bold underline">Company Database → Warehouses</Link>.</Notice>}
      <DocForm
        header={await grnHeader()} lines={GRN_LINES} initial={initial} cols={4} headerTitle="Receipt details"
        action={async (v) => { "use server"; return saveGrnAction(v); }}
        submitLabel="Save draft GRN" redirectTo="/operations/grn/{id}" cancelHref="/operations/grn"
        footerNote="Next: check the draft, then press Confirm to add the coils to stock."
      />
    </>
  );
}
