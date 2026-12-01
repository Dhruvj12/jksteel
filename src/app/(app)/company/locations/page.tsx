import { MapPin } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, EmptyState, Badge, Weight } from "@/components/ui";
import { Toolbar, type SP, listParams } from "@/components/list";
import { FilterSelect, SearchBox, ClearFilters } from "@/components/client/controls";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { titleCase } from "@/lib/utils";
import { saveLocationAction } from "../actions";
import { formValues } from "../fields";

export const metadata = { title: "Locations" };
const TYPES = ["ZONE", "BAY", "RACK", "SHELF", "COIL_SLOT", "YARD", "STAGING", "OTHER"].map((t) => ({ value: t, label: titleCase(t) }));

export default async function Locations({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const p = listParams(sp);
  const manage = user.permissions.has("warehouses.manage");
  const warehouses = await db.warehouse.findMany({ orderBy: { name: "asc" } });
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const locs = await db.location.findMany({
    where: { warehouseId: p.get("warehouse"), ...(p.q ? { OR: [{ code: ci(p.q) }, { name: ci(p.q) }] } : {}) },
    include: { warehouse: true, parent: true },
    orderBy: [{ warehouse: { name: "asc" } }, { code: "asc" }],
  });
  const stock = await db.inventoryCoil.groupBy({ by: ["locationId"], where: { status: { in: ON_HAND_STATUSES }, locationId: { in: locs.map((l) => l.id) } }, _sum: { currentWeightKg: true }, _count: true });
  const sm = new Map(stock.map((s) => [s.locationId, s]));
  const fields = (whId?: string): FieldDef[] => [
    { name: "warehouseId", label: "Warehouse", type: "select", required: true, options: warehouses.map((w) => ({ value: w.id, label: w.name })) },
    { name: "code", label: "Code", required: true, hint: "Short and printed on labels, e.g. B1-R3" },
    { name: "name", label: "Name", required: true, placeholder: "e.g. Bay 1, Rack 3" },
    { name: "type", label: "Type", type: "select", required: true, options: TYPES },
    { name: "parentId", label: "Inside (optional)", type: "select", options: locs.filter((l) => !whId || l.warehouseId === whId).map((l) => ({ value: l.id, label: `${l.warehouse.code} · ${l.code}` })) },
    { name: "capacityKg", label: "Capacity (kg)", type: "number" },
    { name: "isActive", label: "Active", type: "checkbox" },
  ];
  const add = manage && warehouses.length > 0 && <EntityFormButton title="New location" label="New location" variant="primary" fields={fields(p.get("warehouse"))} initial={{ warehouseId: p.get("warehouse") ?? warehouses[0]?.id, type: "BAY", isActive: true }} action={async (v) => { "use server"; return saveLocationAction(v); }} />;
  return (
    <>
      <PageHeader title="Locations" description="Where coils sit inside each warehouse. A coil's location is shown on its label and when picking for dispatch." actions={add} />
      <Card>
        <Toolbar count={locs.length} noun="location">
          <SearchBox placeholder="Code or name…" />
          <FilterSelect param="warehouse" label="Warehouse" options={warehouses.map((w) => ({ value: w.id, label: w.name }))} />
          <ClearFilters />
        </Toolbar>
        {locs.length === 0 ? <EmptyState icon={<MapPin className="h-5 w-5" />} title="No locations yet" description="Add bays, racks or yard areas so each coil can be found quickly." action={add} /> : (
          <Table>
            <THead><tr><TH>Code</TH><TH>Name</TH><TH>Warehouse</TH><TH>Type</TH><TH>Inside</TH><TH align="right">Coils</TH><TH align="right">Stock</TH><TH align="right">Capacity</TH><TH>Status</TH>{manage && <TH />}</tr></THead>
            <tbody>{locs.map((l) => {
              const s = sm.get(l.id);
              const kg = Number(s?._sum.currentWeightKg ?? 0);
              const full = l.capacityKg && kg > Number(l.capacityKg);
              return (
                <TR key={l.id}>
                  <TD className="num font-bold">{l.code}</TD><TD>{l.name}</TD><TD>{l.warehouse.name}</TD><TD>{titleCase(l.type)}</TD><TD>{l.parent?.code ?? "—"}</TD>
                  <TD align="right">{s?._count ?? 0}</TD>
                  <TD align="right" className={full ? "font-bold text-bad" : ""}><Weight kg={kg} compact /></TD>
                  <TD align="right">{l.capacityKg ? <Weight kg={Number(l.capacityKg)} compact /> : "—"}</TD>
                  <TD>{l.isActive ? <Badge tone="ok" dot>Active</Badge> : <Badge dot>Inactive</Badge>}</TD>
                  {manage && <TD align="right"><EntityFormButton title={`Edit ${l.code}`} icon="edit" size="sm" variant="ghost" fields={fields(l.warehouseId)} initial={formValues(l, ["warehouseId", "code", "name", "type", "parentId", "capacityKg", "isActive"])} action={async (v) => { "use server"; return saveLocationAction(v, l.id); }} /></TD>}
                </TR>
              );
            })}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
