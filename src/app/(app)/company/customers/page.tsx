import { Prisma } from "@prisma/client";
import { Users } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { EntityFormButton } from "@/components/client/entity-form";
import { DataList } from "@/components/data-list";
import { saveCustomerAction } from "../actions";
import { CUSTOMER_FIELDS } from "../fields";

export const metadata = { title: "Customers" };

export default async function Customers({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("parties.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.CustomerWhereInput = {
    status: (p.get("status") as Prisma.CustomerWhereInput["status"]) ?? { not: "ARCHIVED" },
    ...(p.q ? { OR: [{ name: ci(p.q) }, { code: ci(p.q) }, { gstin: ci(p.q) }, { contactPerson: ci(p.q) }, { phone: ci(p.q) }] } : {}),
  };
  const [rows, total] = await Promise.all([
    db.customer.findMany({ where, include: { _count: { select: { salesOrders: true, dispatches: true } } }, orderBy: { name: "asc" }, skip: p.skip, take: p.pageSize }),
    db.customer.count({ where }),
  ]);
  const add = user.permissions.has("parties.manage") && (
    <EntityFormButton title="New customer" label="New customer" variant="primary" cols={3} fields={CUSTOMER_FIELDS} initial={{ status: "ACTIVE" }} submitLabel="Add customer"
      action={async (v) => { "use server"; return saveCustomerAction(v); }} />
  );
  return (
    <>
      <PageHeader title="Customers" description="Who you sell to. The GSTIN here is what E-Way Bills are checked against." actions={add} />
      <Card>
        <Toolbar count={total} noun="customer">
          <SearchBox placeholder="Name, code, GSTIN, contact, phone…" />
          <FilterSelect param="status" label="Status" options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }, { value: "ARCHIVED", label: "Archived" }]} />
          <ClearFilters />
        </Toolbar>
        <DataList rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/company/customers" sp={sp} href={(r) => `/company/customers/${r.id}`}
          empty={{ icon: <Users className="h-5 w-5" />, title: p.q ? "No customers match" : "No customers yet", description: p.q ? "Try a shorter search." : "Add customers one by one, or import a list in Administration → Import.", action: !p.q && add }}
          cols={[
            { label: "Customer", render: (r) => <span className="font-bold">{r.name}</span> },
            { label: "Code", render: (r) => r.code },
            { label: "GSTIN", render: (r) => <span className="num">{r.gstin ?? "—"}</span> },
            { label: "State", render: (r) => r.state ?? "—" },
            { label: "Contact", render: (r) => [r.contactPerson, r.phone].filter(Boolean).join(" · ") || "—" },
            { label: "Orders", align: "right", render: (r) => r._count.salesOrders },
            { label: "Dispatches", align: "right", render: (r) => r._count.dispatches },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]} />
      </Card>
    </>
  );
}
