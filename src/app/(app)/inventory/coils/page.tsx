import { Download, Printer } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { Toolbar, type SP, hrefWith } from "@/components/list";
import { CoilFilters, CoilTable } from "@/components/coil-table";

export const metadata = { title: "Coil Registry" };

export default async function CoilRegistry({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title="Coil Registry"
        description="Every physical coil, bundle and strip with its unique Coil ID. Partially consumed coils stay here with their remaining weight."
        actions={<>
          <a href={hrefWith("/inventory/labels", sp, {})} className={buttonClass("secondary")}><Printer className="h-4 w-4" /> Print labels</a>
          {user.permissions.has("reports.export") && <a href={hrefWith("/api/export/coils", sp, { format: "csv" })} className={buttonClass("secondary")}><Download className="h-4 w-4" /> CSV</a>}
          {user.permissions.has("reports.export") && <a href={hrefWith("/api/export/coils", sp, { format: "xlsx" })} className={buttonClass("secondary")}><Download className="h-4 w-4" /> Excel</a>}
        </>}
      />
      <Card>
        <Toolbar><CoilFilters /></Toolbar>
        <CoilTable sp={sp} path="/inventory/coils" showCost={user.permissions.has("inventory.cost")} />
      </Card>
    </>
  );
}
