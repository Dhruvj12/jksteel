import { requirePagePermission } from "@/lib/auth";
import { Card, CardHeader, CardBody, PageHeader, Table, THead, TH, TR, TD, Weight } from "@/components/ui";
import { BarList, SERIES } from "@/components/bars";
import { Toolbar, type SP } from "@/components/list";
import { CoilFilters, CoilTable, coilFilterFromParams } from "@/components/coil-table";
import { agingBuckets, coilWhere } from "@/server/queries/inventory";
import { getSettings } from "@/server/services/settings";
import { fmtInr } from "@/lib/utils";

export const metadata = { title: "Stock Aging" };

export default async function Aging({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const settings = await getSettings();
  const buckets = await agingBuckets(settings.alerts.agingBucketsDays);
  const sel = typeof sp.bucket === "string" ? buckets[Number(sp.bucket)] : undefined;
  const base = coilWhere(coilFilterFromParams(sp));
  const where = sel
    ? { ...base, receivedAt: { lte: new Date(Date.now() - sel.minDays * 86400000), ...(sel.maxDays ? { gt: new Date(Date.now() - sel.maxDays * 86400000) } : {}) } }
    : { ...base, receivedAt: { lte: new Date(Date.now() - (settings.alerts.agingBucketsDays.at(-1) ?? 180) * 86400000) } };
  const canCost = user.permissions.has("inventory.cost");
  return (
    <>
      <PageHeader title="Stock Aging" description="How long material has been in stock, measured from the receipt date of each coil. Child coils from processing start a new date. Buckets are configurable in System Settings." />
      <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card><CardHeader title="Weight by age" /><CardBody><BarList data={buckets} hrefFor={(k) => `/inventory/aging?bucket=${k}`} color={SERIES[3]} /></CardBody></Card>
        <Card>
          <CardHeader title="Aging summary" />
          <Table>
            <THead><tr><TH>Age</TH><TH align="right">Coils</TH><TH align="right">Weight</TH>{canCost && <TH align="right">Value</TH>}</tr></THead>
            <tbody>{buckets.map((b) => <TR key={b.key}><TD>{b.label}</TD><TD align="right">{b.coils}</TD><TD align="right"><Weight kg={b.kg} compact /></TD>{canCost && <TD align="right">{fmtInr(b.value)}</TD>}</TR>)}</tbody>
          </Table>
        </Card>
      </div>
      <Card>
        <CardHeader title={sel ? `Coils aged ${sel.label}` : `Coils older than ${settings.alerts.agingBucketsDays.at(-1)} days`} description="Oldest stock should be prioritised for allocation" />
        <Toolbar><CoilFilters /></Toolbar>
        <CoilTable sp={{ sort: "received", dir: "asc", ...sp }} path="/inventory/aging" where={where} showCost={canCost} />
      </Card>
    </>
  );
}
