import { requirePagePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { saveSalesOrderAction } from "../../actions";
import { SO_LINES } from "../../lines";
import { soHeader } from "../so-header";

export const metadata = { title: "New sales order" };

export default async function NewSO() {
  await requirePagePermission("sales.manage");
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Sales Orders", href: "/orders/sales" }, { label: "New" }]} title="New sales order" description="Saved as a draft. Confirm it to start reserving coils for the customer." />
      <DocForm
        header={await soHeader()} lines={SO_LINES} initial={{ orderDate: new Date().toISOString().slice(0, 10) }}
        action={async (v) => { "use server"; return saveSalesOrderAction(v); }}
        submitLabel="Save draft" redirectTo="/orders/sales/{id}" cancelHref="/orders/sales"
      />
    </>
  );
}
