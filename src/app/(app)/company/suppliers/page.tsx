import { Prisma } from "@prisma/client";
import { Factory } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { EntityFormButton } from "@/components/client/entity-form";
import { DataList } from "@/components/data-list";
import { saveSupplierAction } from "../actions";
import { SUPPLIER_FIELDS } from "../fields";

export const metadata = { title: "Suppliers" };

export default async function Suppliers({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("parties.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.SupplierWhereInput = {
    status: (p.get("status") as Prisma.SupplierWhereInput["status"]) ?? { not: "ARCHIVED" },
    ...(p.q ? { OR: [{ name: ci(p.q) }, { code: ci(p.q) }, { gstin: ci(p.q) }, { productsNote: ci(p.q) }, { city: ci(p.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.supplier.findMany({ where, include: { _count: { select: { purchaseOrders: true, coils: true } }, mills: { include: { mill: true } } }, orderBy: { name: "asc" }, skip: p.skip, take: p.pageSize }),
    db.supplier.count({ where }),
  ]);
  const add = user.permissions.has("parties.manage") && (
    <EntityFormButton title="New supplier" label="New supplier" variant="primary" cols={3} fields={SUPPLIER_FIELDS} initial={{ status: "ACTIVE", country: "India" }} submitLabel="Add supplier"
      action={async (v) => { "use server"; return saveSupplierAction(v); }} />
  );
  return (
    <>
      <PageHeader title="Suppliers" description="Who you buy coils from, and which mills they bring material from." actions={add} />
      <Card>
        <Toolbar count={total} noun="supplier">
          <SearchBox placeholder="Name, code, GSTIN, city, products…" />
          <FilterSelect param="status" label="Status" options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }, { value: "ARCHIVED", label: "Archived" }]} />
          <ClearFilters />
        </Toolbar>
        <DataList rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/company/suppliers" sp={sp} href={(r) => `/company/suppliers/${r.id}`}
          empty={{ icon: <Factory className="h-5 w-5" />, title: p.q ? "No suppliers match" : "No suppliers yet", description: p.q ? "Try a shorter search." : "Add your suppliers so purchase orders and receipts can be recorded against them.", action: !p.q && add }}
          cols={[
            { label: "Supplier", render: (r) => <span className="font-bold">{r.name}</span> },
            { label: "Code", render: (r) => r.code },
            { label: "GSTIN", render: (r) => <span className="num">{r.gstin ?? "—"}</span> },
            { label: "City", render: (r) => r.city ?? "—" },
            { label: "Supplies", render: (r) => <span className="line-clamp-1 max-w-[220px]">{r.productsNote ?? (r.mills.map((m) => m.mill.name).join(", ") || "—")}</span> },
            { label: "POs", align: "right", render: (r) => r._count.purchaseOrders },
            { label: "Coils received", align: "right", render: (r) => r._count.coils },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]} />
      </Card>
    </>
  );
}
