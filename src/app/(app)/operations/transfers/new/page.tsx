import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { createTransferAction } from "../../actions";

export const metadata = { title: "New stock transfer" };

export default async function NewTransfer() {
  await requirePagePermission("transfers.manage");
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const wh = warehouses.map((w) => ({ value: w.id, label: w.name }));
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Stock Transfers", href: "/operations/transfers" }, { label: "New" }]} title="New stock transfer"
        description="Move whole coils between warehouses. While in transit they stay counted at the source, so stock is never counted twice." />
      <DocForm cols={3} headerTitle="Transfer details"
        header={[
          { name: "fromWarehouseId", label: "From warehouse", type: "select", required: true, options: wh },
          { name: "toWarehouseId", label: "To warehouse", type: "select", required: true, options: wh },
          { name: "vehicleNo", label: "Vehicle no." },
          { name: "remarks", label: "Remarks", type: "textarea", span: 3 },
        ]}
        lines={{
          name: "items", title: "Coils to move", addLabel: "Add coil",
          columns: [
            { key: "coilId", label: "Coil", type: "combobox", loadUrl: "/api/lookup/coils?onhand=1&warehouseId={fromWarehouseId}", required: true, width: "380px" },
            { key: "toLocationId", label: "Put at (destination)", optionsUrl: "/api/lookup/locations?warehouseId={toWarehouseId}", width: "220px" },
          ],
        }}
        initial={{}}
        action={async (v) => { "use server"; return createTransferAction(v); }}
        submitLabel="Request transfer" redirectTo="/operations/transfers/{id}" cancelHref="/operations/transfers" />
    </>
  );
}
