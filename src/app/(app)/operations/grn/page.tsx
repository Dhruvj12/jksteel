import { Prisma } from "@prisma/client";
import { PackagePlus, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, StatusBadge, Weight } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList } from "@/components/data-list";
import { fmtDate, titleCase } from "@/lib/utils";
import { INWARD_TYPES } from "./grn-form";

export const metadata = { title: "Goods Receipt Notes" };

export default async function GRNs({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inward.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.GRNWhereInput = {
    status: p.get("status") as Prisma.GRNWhereInput["status"],
    warehouseId: p.get("warehouse"),
    inwardType: p.get("type") as Prisma.GRNWhereInput["inwardType"],
    ...(p.q ? { OR: [{ grnNo: ci(p.q) }, { invoiceNo: ci(p.q) }, { supplier: { name: ci(p.q) } }, { vehicleNo: ci(p.q) }, { purchaseOrder: { poNo: ci(p.q) } }] } : {}),
  };
  const [rows, total, warehouses] = await Promise.all([
    db.gRN.findMany({ where, include: { supplier: true, warehouse: true, purchaseOrder: true, items: { select: { actualWeightKg: true } } }, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.gRN.count({ where }),
    db.warehouse.findMany({ orderBy: { name: "asc" } }),
  ]);
  const newBtn = user.permissions.has("inward.create") && <LinkButton href="/operations/inward" variant="primary"><Plus className="h-4 w-4" /> Record inward</LinkButton>;
  const filtered = !!(p.q || p.get("status") || p.get("warehouse") || p.get("type"));
  return (
    <>
      <PageHeader title="Goods Receipt Notes" description="Every receipt of material. Drafts can be corrected; confirming a GRN creates the coils in stock." actions={newBtn} />
      <Card>
        <Toolbar count={total} noun="GRN">
          <SearchBox placeholder="GRN no., invoice, supplier, vehicle, PO…" />
          <FilterSelect param="status" label="Status" options={[{ value: "DRAFT", label: "Draft (not in stock yet)" }, { value: "CONFIRMED", label: "Confirmed" }, { value: "CANCELLED", label: "Cancelled" }]} />
          <FilterSelect param="type" label="Type" options={INWARD_TYPES} />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <ClearFilters />
        </Toolbar>
        <DataList
          rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/operations/grn" sp={sp} href={(r) => `/operations/grn/${r.id}`}
          empty={{ icon: <PackagePlus className="h-5 w-5" />, title: filtered ? "No receipts match" : "No goods received yet", description: filtered ? "Try another search or filter." : "Record what arrives at the gate with Record inward. Each coil gets a Coil ID when the GRN is confirmed.", action: !filtered && newBtn }}
          cols={[
            { label: "GRN", render: (r) => <span className="font-bold text-accent">{r.grnNo}</span> },
            { label: "Received", render: (r) => fmtDate(r.receivedAt) },
            { label: "Type", render: (r) => titleCase(r.inwardType) },
            { label: "Supplier", render: (r) => <span className="font-semibold">{r.supplier?.name ?? "—"}</span> },
            { label: "Invoice / PO", render: (r) => [r.invoiceNo, r.purchaseOrder?.poNo].filter(Boolean).join(" · ") || "—" },
            { label: "Warehouse", render: (r) => r.warehouse.name },
            { label: "Coils", align: "right", render: (r) => r.items.length },
            { label: "Weight", align: "right", render: (r) => <Weight kg={r.items.reduce((s, i) => s + Number(i.actualWeightKg), 0)} /> },
            { label: "Status", render: (r) => <StatusBadge status={r.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
