import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, Badge } from "@/components/ui";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { saveUnitAction } from "../../inventory/catalog-actions";

export const metadata = { title: "Units" };

const FIELDS: FieldDef[] = [
  { name: "code", label: "Code", required: true, placeholder: "KG, MT, PCS" },
  { name: "name", label: "Name", required: true },
  { name: "kind", label: "Measures", type: "select", required: true, options: [{ value: "WEIGHT", label: "Weight" }, { value: "COUNT", label: "Count" }, { value: "LENGTH", label: "Length" }, { value: "AREA", label: "Area" }] },
  { name: "toKgFactor", label: "1 unit = how many kg", type: "number", hint: "Weight units only (MT = 1000)" },
  { name: "isActive", label: "Active", type: "checkbox" },
];

export default async function Units() {
  await requirePagePermission("admin.settings");
  const units = await db.unit.findMany({ orderBy: [{ kind: "asc" }, { code: "asc" }] });
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Units" }]} title="Units" description="Units of measure. All stock is held in kilograms; other weight units are converted using their factor (also used to read E-Way Bill quantities)."
        actions={<EntityFormButton title="New unit" label="New unit" variant="primary" fields={FIELDS} initial={{ kind: "WEIGHT", isActive: true }} action={async (v) => { "use server"; return saveUnitAction(v); }} />} />
      <Card>
        <Table>
          <THead><tr><TH>Code</TH><TH>Name</TH><TH>Measures</TH><TH align="right">In kg</TH><TH>Status</TH><TH /></tr></THead>
          <tbody>{units.map((u) => (
            <TR key={u.id}>
              <TD className="font-bold">{u.code}</TD><TD>{u.name}</TD><TD>{u.kind.charAt(0) + u.kind.slice(1).toLowerCase()}</TD>
              <TD align="right">{u.toKgFactor ? Number(u.toKgFactor).toLocaleString("en-IN") : "—"}</TD>
              <TD>{u.isActive ? <Badge tone="ok" dot>Active</Badge> : <Badge dot>Inactive</Badge>}</TD>
              <TD align="right"><EntityFormButton title={`Edit ${u.code}`} icon="edit" size="sm" variant="ghost" fields={FIELDS} initial={{ code: u.code, name: u.name, kind: u.kind, toKgFactor: u.toKgFactor ? String(u.toKgFactor) : "", isActive: u.isActive }} action={async (v) => { "use server"; return saveUnitAction(v, u.id); }} /></TD>
            </TR>
          ))}</tbody>
        </Table>
      </Card>
    </>
  );
}
