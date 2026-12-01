import { requirePagePermission } from "@/lib/auth";
import { PageHeader } from "@/components/ui";
import { DocForm } from "@/components/client/doc-form";
import { savePurchaseOrderAction } from "../../actions";
import { PO_LINES } from "../../lines";
import { poHeader } from "../po-header";

export const metadata = { title: "New purchase order" };

export default async function NewPO() {
  await requirePagePermission("purchase.manage");
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Purchase Orders", href: "/orders/purchase" }, { label: "New" }]} title="New purchase order" description="Saved as a draft. Send it for approval, then mark it ordered once the supplier has it." />
      <DocForm
        header={await poHeader()} lines={PO_LINES} initial={{ orderDate: new Date().toISOString().slice(0, 10) }}
        action={async (v) => { "use server"; return savePurchaseOrderAction(v); }}
        submitLabel="Save draft" redirectTo="/orders/purchase/{id}" cancelHref="/orders/purchase"
      />
    </>
  );
}
