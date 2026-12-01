import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader, Table, THead, TH, TR, TD, Badge } from "@/components/ui";
import { EntityFormButton } from "@/components/client/entity-form";
import { getSettings } from "@/server/services/settings";
import { getNumberingSchemes, fiscalYear } from "@/server/numbering";
import { saveNumberingAction } from "../actions";
import { SettingsForm } from "./settings-form";

export const metadata = { title: "System Settings" };

const KIND_LABEL: Record<string, string> = {
  COIL: "Coil ID", GRN: "Goods receipt", PO: "Purchase order", SO: "Sales order", DISPATCH: "Dispatch", PROCESSING: "Processing job", TRANSFER: "Stock transfer",
  ADJUSTMENT: "Stock adjustment", RETURN: "Return", CUSTOMER: "Customer code", SUPPLIER: "Supplier code", MILL: "Mill code", PRODUCT: "Product SKU",
};

export default async function Settings() {
  await requirePagePermission("admin.settings");
  const s = await getSettings();
  const schemes = await db.$transaction((tx) => getNumberingSchemes(tx));
  const fy = fiscalYear();
  const example = (k: string, sc: { prefix: string; padding: number; yearly?: boolean }) => `${sc.prefix.replace("{WH}", "TAL")}${sc.yearly ? `${fy}-` : ""}${"1".padStart(sc.padding, "0")}`;
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "System Settings" }]} title="System Settings" description="Company details and the rules the system enforces. Every change is recorded in the audit log." />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <SettingsForm section="company" title="Company" description="Printed on labels and used to check E-Way Bills" initial={s.company} fields={[
          { name: "name", label: "Display name" }, { name: "legalName", label: "Legal name" }, { name: "gstin", label: "GSTIN", hint: "E-Way Bills from a different GSTIN are flagged" },
          { name: "stateCode", label: "State code", hint: "2 digits, e.g. 27 for Maharashtra" }, { name: "phone", label: "Phone" }, { name: "email", label: "Email" },
          { name: "address", label: "Address", type: "textarea", span: 2 },
        ]} />
        <div className="space-y-6">
          <SettingsForm section="dispatch" title="Dispatch" initial={s.dispatch} fields={[
            { name: "requireEwayBill", label: "Require a verified E-Way Bill before confirming a dispatch", type: "checkbox", span: 2, hint: "When off, a dispatch can be confirmed directly (e.g. local deliveries below the E-Way Bill limit)." },
          ]} />
          <SettingsForm section="adjustments" title="Stock adjustments" initial={s.adjustments} fields={[
            { name: "requireApproval", label: "Adjustments need approval before they change stock", type: "checkbox", span: 2, hint: "Users with approval permission still have their own requests applied after approval." },
          ]} />
          <SettingsForm section="processing" title="Processing" initial={s.processing} fields={[
            { name: "lossTolerancePct", label: "Allowed unaccounted loss (%)", type: "number", hint: "Above this, completing a job needs an explicit override" },
          ]} />
        </div>
        <SettingsForm section="ewaybill" title="E-Way Bill checks" description="How strictly uploaded E-Way Bills are compared with dispatches" initial={s.ewaybill} fields={[
          { name: "weightTolerancePct", label: "Quantity tolerance (%)", type: "number" }, { name: "thicknessTolMm", label: "Thickness tolerance (mm)", type: "number" },
          { name: "widthTolMm", label: "Width tolerance (mm)", type: "number" },
          { name: "requireGstinMatch", label: "Recipient GSTIN must match the customer", type: "checkbox", span: 2 },
          { name: "blockOnMismatch", label: "Mismatches block confirmation (otherwise they are warnings)", type: "checkbox", span: 2 },
          { name: "ocrEnabled", label: "Read scanned / photographed E-Way Bills (OCR)", type: "checkbox", span: 2 },
          { name: "llmExtraction", label: "Use AI-assisted reading when an API key is configured", type: "checkbox", span: 2, hint: "Only used for documents that cannot be read reliably otherwise" },
        ]} />
        <div className="space-y-6">
          <SettingsForm section="alerts" title="Alerts & aging" initial={s.alerts} fields={[
            { name: "agingBucketsDays", label: "Aging buckets (days)", type: "list", hint: "Comma separated, e.g. 30, 60, 90, 180", span: 2 },
            { name: "criticalPctOfMin", label: "Critical when below this % of minimum stock", type: "number" },
          ]} />
          <SettingsForm section="documents" title="Documents" initial={s.documents} fields={[
            { name: "maxSizeMb", label: "Largest upload (MB)", type: "number" },
            { name: "docTypes", label: "Document types", type: "list", span: 2, hint: "Comma separated, CAPITALS_WITH_UNDERSCORES" },
          ]} />
        </div>
      </div>
      <Card className="mt-6">
        <CardHeader title="Document numbering" description={`How new documents are numbered. Yearly series restart each financial year (current: ${fy}). Changes apply to new documents only.`} />
        <Table>
          <THead><tr><TH>Document</TH><TH>Prefix</TH><TH align="right">Digits</TH><TH>Restarts yearly</TH><TH>Next number looks like</TH><TH /></tr></THead>
          <tbody>{Object.entries(schemes).map(([k, sc]) => (
            <TR key={k}>
              <TD className="font-bold">{KIND_LABEL[k] ?? k}</TD><TD className="num">{sc.prefix}</TD><TD align="right">{sc.padding}</TD>
              <TD>{sc.yearly ? <Badge tone="accent">Yes</Badge> : "No"}</TD><TD className="num font-semibold">{example(k, sc)}</TD>
              <TD align="right"><EntityFormButton title={`${KIND_LABEL[k] ?? k} numbering`} icon="edit" size="sm" variant="ghost"
                description={k === "COIL" ? "Keep {WH} in the prefix: it is replaced by the warehouse code." : undefined}
                fields={[{ name: "prefix", label: "Prefix", required: true }, { name: "padding", label: "Digits", type: "number", required: true }, { name: "yearly", label: "Restart every financial year", type: "checkbox" }]}
                initial={{ prefix: sc.prefix, padding: String(sc.padding), yearly: !!sc.yearly }} action={async (v) => { "use server"; return saveNumberingAction(k, v); }} /></TD>
            </TR>
          ))}</tbody>
        </Table>
      </Card>
    </>
  );
}
