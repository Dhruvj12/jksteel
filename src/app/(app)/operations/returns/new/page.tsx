import Link from "next/link";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, buttonClass } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { customerReturnAction, supplierReturnAction } from "../../actions";

export const metadata = { title: "Record a return" };

export default async function NewReturn({ searchParams }: { searchParams: Promise<{ type?: string }> }) {
  await requirePagePermission("returns.manage");
  const supplier = (await searchParams).type === "supplier";
  const warehouses = await db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  const tabs = (
    <div className="flex gap-2">
      <Link href="/operations/returns/new?type=customer" className={buttonClass(supplier ? "ghost" : "secondary", "sm")}>From a customer</Link>
      <Link href="/operations/returns/new?type=supplier" className={buttonClass(supplier ? "secondary" : "ghost", "sm")}>To a supplier</Link>
    </div>
  );
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Returns", href: "/operations/returns" }, { label: "New" }]} actions={tabs}
        title={supplier ? "Return to supplier" : "Customer return"}
        description={supplier ? "Material sent back to the supplier leaves stock immediately." : "The weight goes back onto the coil that was dispatched. It stays on hold (not sellable) until you inspect it."} />
      {supplier ? (
        <DocForm key="s" cols={3} headerTitle="Return details"
          header={[
            { name: "supplierId", label: "Supplier", type: "combobox", loadUrl: "/api/lookup/suppliers", required: true },
            { name: "vehicleNo", label: "Vehicle no." },
            { name: "documentRef", label: "Debit note / challan no." },
            { name: "reason", label: "Reason", type: "textarea", required: true, span: 3, placeholder: "e.g. Surface defects found on unwinding" },
          ]}
          lines={{ name: "items", title: "Coils going back", addLabel: "Add coil", columns: [
            { key: "coilId", label: "Coil", type: "combobox", loadUrl: "/api/lookup/coils?onhand=1", required: true, width: "380px", fill: { weightKg: "currentWeightKg" } },
            { key: "weightKg", label: "Weight returned (kg)", type: "number", required: true, sum: true, unit: "kg", width: "170px" },
          ] }}
          initial={{}} action={async (v) => { "use server"; return supplierReturnAction(v); }}
          submitLabel="Record return" redirectTo="/operations/returns/{id}" cancelHref="/operations/returns" />
      ) : (
        <DocForm key="c" cols={3} headerTitle="Return details"
          header={[
            { name: "customerId", label: "Customer", type: "combobox", loadUrl: "/api/lookup/customers", required: true },
            { name: "warehouseId", label: "Received at", type: "select", required: true, options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
            { name: "vehicleNo", label: "Vehicle no." },
            { name: "documentRef", label: "Customer's return challan / credit note" },
            { name: "reason", label: "Reason", type: "textarea", required: true, span: 2, placeholder: "e.g. Width out of tolerance" },
          ]}
          lines={{ name: "items", title: "Coils coming back", description: "Only coils dispatched to this customer are listed.", addLabel: "Add coil", columns: [
            { key: "coilId", label: "Coil", type: "combobox", loadUrl: "/api/lookup/coils?dispatched=1&customerId={customerId}", required: true, width: "380px" },
            { key: "weightKg", label: "Weight returned (kg)", type: "number", required: true, sum: true, unit: "kg", width: "170px" },
            { key: "locationId", label: "Put at", optionsUrl: "/api/lookup/locations?warehouseId={warehouseId}", width: "200px" },
          ] }}
          initial={warehouses.length === 1 ? { warehouseId: warehouses[0].id } : {}} action={async (v) => { "use server"; return customerReturnAction(v); }}
          submitLabel="Receive return" redirectTo="/operations/returns/{id}" cancelHref="/operations/returns" />
      )}
    </>
  );
}
