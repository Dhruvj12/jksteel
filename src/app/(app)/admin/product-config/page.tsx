import Link from "next/link";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader, Table, THead, TH, TR, TD, Badge, Notice } from "@/components/ui";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { saveGradeAction, saveAttributeAction } from "../../inventory/catalog-actions";

export const metadata = { title: "Product Configuration" };

const GRADE_FIELDS: FieldDef[] = [
  { name: "code", label: "Grade", required: true, placeholder: "e.g. DX51D, SPCC, IS 513 CR2" },
  { name: "standard", label: "Standard", placeholder: "e.g. EN 10346" },
  { name: "family", label: "Family", placeholder: "CR, HR, GI, GA, SS…" },
  { name: "isActive", label: "Active", type: "checkbox" },
  { name: "description", label: "Description", type: "textarea", span: 2 },
];
const ATTR_FIELDS: FieldDef[] = [
  { name: "label", label: "Label", required: true, placeholder: "e.g. Coating mass" },
  { name: "code", label: "Code", required: true, hint: "Lowercase, used internally (coating_mass)" },
  { name: "dataType", label: "Type of value", type: "select", required: true, options: [{ value: "TEXT", label: "Text" }, { value: "NUMBER", label: "Number" }, { value: "SELECT", label: "Choose from a list" }, { value: "BOOLEAN", label: "Yes / No" }, { value: "DATE", label: "Date" }] },
  { name: "unit", label: "Unit", placeholder: "g/m², HRB, W/kg…" },
  { name: "options", label: "List choices (comma separated)", span: 2, hint: "Only for 'Choose from a list'" },
  { name: "description", label: "Help text", type: "textarea", span: 2 },
  { name: "isActive", label: "Active", type: "checkbox" },
];

export default async function ProductConfig() {
  await requirePagePermission("products.manage");
  const [grades, attrs] = await Promise.all([
    db.grade.findMany({ orderBy: [{ family: "asc" }, { code: "asc" }] }),
    db.attributeDefinition.findMany({ orderBy: { label: "asc" }, include: { _count: { select: { categories: true } } } }),
  ]);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Product Configuration" }]} title="Product Configuration"
        description="The building blocks used when defining products and recording coils: steel grades and extra attributes." />
      <Notice tone="info" className="mb-6">Choose which attributes each category uses in <Link href="/admin/categories" className="font-bold underline">Category Configuration</Link>.</Notice>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader title={`Grades (${grades.length})`} description="Offered when choosing a product's grade" actions={<EntityFormButton title="New grade" label="Add grade" size="sm" fields={GRADE_FIELDS} initial={{ isActive: true }} action={async (v) => { "use server"; return saveGradeAction(v); }} />} />
          <Table>
            <THead><tr><TH>Grade</TH><TH>Standard</TH><TH>Family</TH><TH>Status</TH><TH /></tr></THead>
            <tbody>{grades.map((g) => (
              <TR key={g.id}>
                <TD className="font-bold">{g.code}</TD><TD>{g.standard || "—"}</TD><TD>{g.family ?? "—"}</TD>
                <TD>{g.isActive ? <Badge tone="ok" dot>Active</Badge> : <Badge dot>Inactive</Badge>}</TD>
                <TD align="right"><EntityFormButton title={`Edit ${g.code}`} icon="edit" size="sm" variant="ghost" fields={GRADE_FIELDS} initial={{ code: g.code, standard: g.standard ?? "", family: g.family ?? "", description: g.description ?? "", isActive: g.isActive }} action={async (v) => { "use server"; return saveGradeAction(v, g.id); }} /></TD>
              </TR>
            ))}</tbody>
          </Table>
        </Card>
        <Card>
          <CardHeader title={`Attributes (${attrs.length})`} description="Extra facts captured per product or per coil" actions={<EntityFormButton title="New attribute" label="Add attribute" size="sm" fields={ATTR_FIELDS} initial={{ dataType: "TEXT", isActive: true }} action={async (v) => { "use server"; return saveAttributeAction(v); }} />} />
          <Table>
            <THead><tr><TH>Attribute</TH><TH>Type</TH><TH>Unit</TH><TH align="right">Categories</TH><TH /></tr></THead>
            <tbody>{attrs.map((a) => (
              <TR key={a.id}>
                <TD><span className="font-bold">{a.label}</span>{!a.isActive && <Badge className="ml-2">Inactive</Badge>}{a.options.length > 0 && <div className="text-[12px] text-muted">{a.options.join(", ")}</div>}</TD>
                <TD>{a.dataType.charAt(0) + a.dataType.slice(1).toLowerCase()}</TD><TD>{a.unit ?? "—"}</TD><TD align="right">{a._count.categories}</TD>
                <TD align="right"><EntityFormButton title={`Edit ${a.label}`} icon="edit" size="sm" variant="ghost" fields={ATTR_FIELDS} initial={{ label: a.label, code: a.code, dataType: a.dataType, unit: a.unit ?? "", options: a.options.join(", "), description: a.description ?? "", isActive: a.isActive }} action={async (v) => { "use server"; return saveAttributeAction(v, a.id); }} /></TD>
              </TR>
            ))}</tbody>
          </Table>
        </Card>
      </div>
    </>
  );
}
