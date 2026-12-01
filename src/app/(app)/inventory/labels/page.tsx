import { headers } from "next/headers";
import QRCode from "qrcode";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, Notice } from "@/components/ui";
import { type SP } from "@/components/list";
import { coilFilterFromParams } from "@/components/coil-table";
import { coilWhere } from "@/server/queries/inventory";
import { getSettings } from "@/server/services/settings";
import { fmtNum } from "@/lib/utils";
import { PrintButton } from "./print-button";
import { Logo } from "@/components/logo";

export const metadata = { title: "Coil labels" };

export default async function Labels({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("inventory.view");
  const sp = await searchParams;
  const ids = typeof sp.ids === "string" ? sp.ids.split(",").filter(Boolean) : [];
  const grn = typeof sp.grn === "string" ? sp.grn : undefined;
  const job = typeof sp.job === "string" ? sp.job : undefined;
  const where = ids.length ? { id: { in: ids } } : grn ? { grnItem: { grnId: grn } } : job ? { sourceJobId: job } : coilWhere(coilFilterFromParams(sp));
  const coils = await db.inventoryCoil.findMany({ where, include: { product: true, warehouse: true, location: true }, orderBy: { coilNo: "asc" }, take: 200 });
  const settings = await getSettings();
  const h = await headers();
  const base = process.env.APP_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("host")}`;
  const labels = await Promise.all(
    coils.map(async (c) => ({ c, svg: await QRCode.toString(`${base}/c/${encodeURIComponent(c.coilNo)}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) })),
  );
  return (
    <>
      <div className="no-print">
        <PageHeader title="Coil labels" description={`${labels.length} label${labels.length === 1 ? "" : "s"}. Scanning a label opens the coil record (sign-in required).`} actions={<PrintButton />} />
        {labels.length === 200 && <Notice tone="warn" className="mb-4">Showing the first 200 coils. Narrow the filters to print the rest.</Notice>}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3">
        {labels.map(({ c, svg }) => (
          <div key={c.id} className="break-inside-avoid rounded-lg border-2 border-ink bg-white p-4 text-ink print:rounded-none">
            <div className="flex items-center justify-between border-b border-ink/20 pb-2">
              <div className="flex items-center gap-2"><Logo size={22} /><span className="text-[13px] font-semibold">{settings.company.name}</span></div>
              <span className="text-[11px] text-muted">{c.warehouse.name}{c.location ? ` · ${c.location.code}` : ""}</span>
            </div>
            <div className="mt-3 flex gap-4">
              <div className="h-[112px] w-[112px] shrink-0" dangerouslySetInnerHTML={{ __html: svg }} />
              <div className="min-w-0 flex-1">
                <div className="num text-[22px] font-bold leading-tight tracking-tight">{c.coilNo}</div>
                <div className="mt-1 truncate text-[13px]">{c.product.name}</div>
                <table className="mt-2 w-full text-[12.5px]">
                  <tbody>
                    <tr><td className="pr-2 text-muted">Grade</td><td className="font-semibold">{c.grade ?? "—"}</td></tr>
                    <tr><td className="pr-2 text-muted">Size</td><td className="font-semibold">{fmtNum(c.thicknessMm, 3)} × {fmtNum(c.widthMm, 1)}{c.lengthMm ? ` × ${fmtNum(c.lengthMm, 0)}` : ""} mm</td></tr>
                    <tr><td className="pr-2 text-muted">Weight</td><td className="font-semibold">{Number(c.currentWeightKg).toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg</td></tr>
                    {c.coating && <tr><td className="pr-2 text-muted">Coating</td><td className="font-semibold">{c.coating}</td></tr>}
                    {c.heatNo && <tr><td className="pr-2 text-muted">Heat</td><td>{c.heatNo}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
