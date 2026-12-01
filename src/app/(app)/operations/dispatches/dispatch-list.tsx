import { Prisma } from "@prisma/client";
import { Truck, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList, statusOptions, OPEN } from "@/components/data-list";
import { fmtDate } from "@/lib/utils";


export async function DispatchList({ sp, path, title, description }: { sp: SP; path: string; title: string; description: string }) {
  const user = await requirePagePermission("dispatch.view");
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const st = p.get("status");
  const where: Prisma.DispatchWhereInput = {
    status: st === OPEN ? { in: ["DRAFT", "READY"] } : (st as Prisma.DispatchWhereInput["status"]),
    warehouseId: p.get("warehouse"),
    ...(p.q ? { OR: [{ dispatchNo: ci(p.q) }, { customer: { name: ci(p.q) } }, { invoiceNo: ci(p.q) }, { vehicleNo: ci(p.q) }, { salesOrder: { soNo: ci(p.q) } }, { items: { some: { coil: { coilNo: ci(p.q) } } } }] } : {}),
  };
  const [rows, total, warehouses] = await Promise.all([
    db.dispatch.findMany({ where, include: { customer: true, salesOrder: true, ewayBill: true, warehouse: true, items: { select: { plannedWeightKg: true, actualWeightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.dispatch.count({ where }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
  ]);
  const newBtn = user.permissions.has("dispatch.create") && <LinkButton href="/operations/dispatches/new" variant="primary"><Plus className="h-4 w-4" /> New dispatch</LinkButton>;
  const filtered = !!(p.q || st || p.get("warehouse"));
  return (
    <>
      <PageHeader title={title} description={description} actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="dispatch">
          <SearchBox placeholder="Dispatch, customer, invoice, vehicle, coil…" />
          <FilterSelect param="status" label="Status" options={statusOptions(["DRAFT", "READY", "CONFIRMED", "CANCELLED"], "Awaiting confirmation")} />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path={path} sp={sp} href={(r) => `/operations/dispatches/${r.id}`}
          empty={{ icon: <Truck className="h-5 w-5" />, title: filtered ? "No dispatches match" : "No dispatches yet", description: filtered ? "Try another search or status." : "Create a dispatch from a confirmed sales order (it starts with the reserved coils), or directly here.", action: !filtered && newBtn }}
          cols={[
            { label: "Dispatch", render: (r) => <span className="font-bold text-accent">{r.dispatchNo}</span> },
            { label: "Date", render: (r) => fmtDate(r.dispatchDate) },
            { label: "Customer", render: (r) => <span className="font-semibold">{r.customer.name}</span> },
            { label: "Order", render: (r) => r.salesOrder?.soNo ?? "—" },
            { label: "Vehicle", render: (r) => r.vehicleNo ?? "—" },
            { label: "E-Way Bill", render: (r) => r.ewayBill ? <span>{r.ewayBill.ewbNo ?? "Uploaded"} <StatusBadge status={r.ewayBill.status} /></span> : <span className="text-muted">None</span> },
            { label: "Coils", align: "right", render: (r) => r.items.length },
            { label: "Weight", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.actualWeightKg ?? i.plannedWeightKg), 0)} /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}

