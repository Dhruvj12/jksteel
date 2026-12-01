import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { createJobAction } from "../../actions";

export const metadata = { title: "New processing job" };

export default async function NewJob() {
  await requirePagePermission("processing.manage");
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Processing", href: "/operations/processing" }, { label: "New job" }]} title="New processing job"
        description="Choose the parent coils to slit or cut. When the job starts they are held so nobody sells them; outputs are recorded when it is completed." />
      <DocForm
        cols={3} headerTitle="Job details"
        header={[
          { name: "processType", label: "Process", type: "select", required: true, options: [{ value: "SLITTING", label: "Slitting" }, { value: "CUT_TO_LENGTH", label: "Cut to length" }, { value: "TRIMMING", label: "Trimming" }, { value: "OTHER", label: "Other" }] },
          { name: "warehouseId", label: "Warehouse", type: "select", required: true, options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
          { name: "plannedDate", label: "Planned date", type: "date" },
          { name: "machine", label: "Machine / line" },
          { name: "operator", label: "Operator" },
          { name: "salesOrderId", label: "For sales order", type: "combobox", loadUrl: "/api/lookup/sales-orders?open=1", placeholder: "Optional" },
          { name: "remarks", label: "Cutting plan / instructions", type: "textarea", span: 3, placeholder: "e.g. Slit 1250 into 4 × 300 mm + edge trim" },
        ]}
        lines={{
          name: "inputs", title: "Parent coils", description: "Only available, unreserved weight can be processed.", addLabel: "Add coil",
          columns: [
            { key: "coilId", label: "Coil", type: "combobox", loadUrl: "/api/lookup/coils?sellable=1&warehouseId={warehouseId}", required: true, width: "360px", fill: { plannedWeightKg: "availableKg" } },
            { key: "plannedWeightKg", label: "Weight to process (kg)", type: "number", required: true, sum: true, unit: "kg", width: "170px" },
          ],
        }}
        initial={{ processType: "SLITTING", plannedDate: new Date().toISOString().slice(0, 10), ...(warehouses.length === 1 ? { warehouseId: warehouses[0].id } : {}) }}
        action={async (v) => { "use server"; return createJobAction(v); }}
        submitLabel="Create job" redirectTo="/operations/processing/{id}" cancelHref="/operations/processing"
      />
    </>
  );
}
