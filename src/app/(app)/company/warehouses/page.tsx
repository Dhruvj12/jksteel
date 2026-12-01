import Link from "next/link";
import { Warehouse as WhIcon } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, EmptyState, Badge, Weight } from "@/components/ui";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { saveWarehouseAction } from "../actions";
import { formValues } from "../fields";

export const metadata = { title: "Warehouses" };

const FIELDS: FieldDef[] = [
  { name: "name", label: "Warehouse name", required: true },
  { name: "code", label: "Short code", required: true, hint: "2–8 letters, appears in every Coil ID (e.g. TAL → JK-TAL-000123). Cannot change once coils exist." },
  { name: "city", label: "City" },
  { name: "state", label: "State" },
  { name: "gstin", label: "GSTIN (if registered separately)" },
  { name: "isActive", label: "Active", type: "checkbox" },
  { name: "address", label: "Address", type: "textarea", span: 2 },
];

export default async function Warehouses() {
  const user = await requirePagePermission("inventory.view");
  const manage = user.permissions.has("warehouses.manage");
  const [whs, stock] = await Promise.all([
    db.warehouse.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { locations: true } } } }),
    db.inventoryCoil.groupBy({ by: ["warehouseId"], where: { status: { in: ON_HAND_STATUSES } }, _sum: { currentWeightKg: true }, _count: true }),
  ]);
  const sm = new Map(stock.map((s) => [s.warehouseId, s]));
  const add = manage && <EntityFormButton title="New warehouse" label="New warehouse" variant="primary" fields={FIELDS} initial={{ isActive: true }} action={async (v) => { "use server"; return saveWarehouseAction(v); }} />;
  return (
    <>
      <PageHeader title="Warehouses" description="Your stocking points. Each has its own locations (bays, racks, yard) where coils are placed." actions={add} />
      <Card>
        {whs.length === 0 ? <EmptyState icon={<WhIcon className="h-5 w-5" />} title="No warehouses yet" description="Add at least one warehouse before recording stock." action={add} /> : (
          <Table>
            <THead><tr><TH>Warehouse</TH><TH>Code</TH><TH>Location</TH><TH>GSTIN</TH><TH align="right">Storage locations</TH><TH align="right">Coils</TH><TH align="right">Stock</TH><TH>Status</TH>{manage && <TH />}</tr></THead>
            <tbody>{whs.map((w) => (
              <TR key={w.id}>
                <TD><Link href={`/inventory/warehouses/${w.id}`} className="font-bold hover:text-accent">{w.name}</Link></TD>
                <TD className="num font-bold">{w.code}</TD><TD>{[w.city, w.state].filter(Boolean).join(", ") || "—"}</TD><TD className="num">{w.gstin ?? "—"}</TD>
                <TD align="right"><Link href={`/company/locations?warehouse=${w.id}`} className="font-bold text-accent hover:underline">{w._count.locations}</Link></TD>
                <TD align="right">{sm.get(w.id)?._count ?? 0}</TD>
                <TD align="right"><Weight kg={Number(sm.get(w.id)?._sum.currentWeightKg ?? 0)} compact /></TD>
                <TD>{w.isActive ? <Badge tone="ok" dot>Active</Badge> : <Badge dot>Inactive</Badge>}</TD>
                {manage && <TD align="right"><EntityFormButton title={`Edit ${w.name}`} icon="edit" size="sm" variant="ghost" fields={FIELDS} initial={formValues(w, FIELDS.map((f) => f.name))} action={async (v) => { "use server"; return saveWarehouseAction(v, w.id); }} /></TD>}
              </TR>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
