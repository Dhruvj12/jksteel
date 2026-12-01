import { Factory } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, StatusBadge, Table, THead, TH, TR, TD, EmptyState } from "@/components/ui";
import { EntityFormButton } from "@/components/client/entity-form";
import { saveMillAction } from "../actions";
import { MILL_FIELDS, formValues } from "../fields";

export const metadata = { title: "Mills / Manufacturers" };

export default async function Mills() {
  const user = await requirePagePermission("parties.view");
  const manage = user.permissions.has("parties.manage");
  const mills = await db.mill.findMany({ orderBy: { name: "asc" }, include: { _count: { select: { coils: true, suppliers: true } } } });
  const add = manage && <EntityFormButton title="New mill" label="New mill" variant="primary" fields={MILL_FIELDS} initial={{ status: "ACTIVE", country: "India" }} action={async (v) => { "use server"; return saveMillAction(v); }} />;
  return (
    <>
      <PageHeader title="Mills / Manufacturers" description="The steel mills that produce the coils (JSW, Tata, AM/NS…). Recorded per coil for traceability and mill test certificates." actions={add} />
      <Card>
        {mills.length === 0 ? <EmptyState icon={<Factory className="h-5 w-5" />} title="No mills yet" description="Add the mills your material comes from. Each coil can then record its mill." action={add} /> : (
          <Table>
            <THead><tr><TH>Mill</TH><TH>Code</TH><TH>Country</TH><TH align="right">Suppliers</TH><TH align="right">Coils</TH><TH>Notes</TH><TH>Status</TH>{manage && <TH />}</tr></THead>
            <tbody>{mills.map((m) => (
              <TR key={m.id}>
                <TD className="font-bold">{m.name}</TD><TD>{m.code}</TD><TD>{m.country ?? "—"}</TD>
                <TD align="right">{m._count.suppliers}</TD><TD align="right">{m._count.coils}</TD>
                <TD className="max-w-[280px] text-[12.5px]">{m.notes}</TD><TD><StatusBadge status={m.status} /></TD>
                {manage && <TD align="right"><EntityFormButton title={`Edit ${m.name}`} icon="edit" size="sm" variant="ghost" fields={MILL_FIELDS} initial={formValues(m, MILL_FIELDS.map((f) => f.name))} action={async (v) => { "use server"; return saveMillAction(v, m.id); }} /></TD>}
              </TR>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
