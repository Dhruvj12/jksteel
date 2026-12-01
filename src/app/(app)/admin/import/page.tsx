import Link from "next/link";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader, Table, THead, TH, TR, TD, Badge, Notice } from "@/components/ui";
import { TEMPLATES } from "@/server/services/imports";
import { fmtDateTime, titleCase } from "@/lib/utils";
import { Importer } from "./importer";

export const metadata = { title: "Import & Opening Stock" };

export default async function ImportPage() {
  await requirePagePermission("admin.import");
  const batches = await db.importBatch.findMany({ orderBy: { createdAt: "desc" }, take: 15 });
  const templates = Object.fromEntries(Object.entries(TEMPLATES).map(([k, t]) => [k, { columns: t.columns, required: t.required, help: t.help }])) as Parameters<typeof Importer>[0]["templates"];
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Import & Opening Stock" }]} title="Import & Opening Stock"
        description="Bring in your existing coils and master data from Excel or CSV. Every file is checked first; nothing is saved unless every row is valid." />
      <Notice tone="info" className="mb-6">For a few coils it is quicker to enter them by hand: <Link href="/operations/inward?type=OPENING_STOCK" className="font-bold underline">record opening stock as a receipt</Link>. Import products, customers and suppliers before opening stock.</Notice>
      <Importer templates={templates} />
      <Card className="mt-6">
        <CardHeader title="Recent imports" />
        {batches.length === 0 ? <div className="px-6 py-5 text-[13.5px]">No imports yet.</div> : (
          <Table>
            <THead><tr><TH>When</TH><TH>Type</TH><TH>File</TH><TH align="right">Rows</TH><TH>Result</TH></tr></THead>
            <tbody>{batches.map((b) => (
              <TR key={b.id}>
                <TD>{fmtDateTime(b.createdAt)}</TD><TD className="font-semibold">{titleCase(b.kind)}</TD><TD>{b.fileName}</TD><TD align="right">{b.rowCount}</TD>
                <TD>{b.errorCount ? <Badge tone="bad" dot>Rejected · {b.errorCount} error(s)</Badge> : <Badge tone="ok" dot>Imported</Badge>}</TD>
              </TR>
            ))}</tbody>
          </Table>
        )}
      </Card>
    </>
  );
}
