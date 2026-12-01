import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { soReservationsAsDispatchRows } from "@/server/queries/docs";
import { saveDispatchAction } from "../../actions";
import { dispatchHeader, DISPATCH_LINES } from "../dispatch-form";

export const metadata = { title: "New dispatch" };

export default async function NewDispatch({ searchParams }: { searchParams: Promise<{ so?: string }> }) {
  await requirePagePermission("dispatch.create");
  const { so: soId } = await searchParams;
  const initial: Record<string, unknown> = { dispatchDate: new Date().toISOString().slice(0, 10) };
  const warehouses = await db.warehouse.findMany({ where: { isActive: true } });
  if (warehouses.length === 1) initial.warehouseId = warehouses[0].id;
  if (soId) {
    const so = await db.salesOrder.findUnique({ where: { id: soId }, include: { customer: true } });
    if (so) {
      const rows = await soReservationsAsDispatchRows(so.id);
      Object.assign(initial, {
        salesOrderId: so.id, salesOrderId__label: `${so.soNo} · ${so.customer.name}`, customerId: so.customerId, customerId__label: so.customer.name,
        warehouseId: so.warehouseId ?? initial.warehouseId, deliveryAddress: so.deliveryAddress ?? "", ...(rows.length ? { items: rows } : {}),
      });
    }
  }
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Dispatches", href: "/operations/dispatches" }, { label: "New" }]} title="New dispatch"
        description="Choose the coils loading on the truck. Nothing leaves stock until the dispatch is confirmed (directly, or by verifying its E-Way Bill)." />
      <DocForm header={await dispatchHeader()} lines={DISPATCH_LINES} initial={initial} cols={4} headerTitle="Dispatch details"
        action={async (v) => { "use server"; return saveDispatchAction(v); }}
        submitLabel="Save dispatch" redirectTo="/operations/dispatches/{id}" cancelHref="/operations/dispatches"
        footerNote="Next: upload the E-Way Bill or confirm the dispatch to deduct stock." />
    </>
  );
}
