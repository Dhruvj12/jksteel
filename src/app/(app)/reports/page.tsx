import Link from "next/link";
import { ArrowRight, BarChart3, IndianRupee, Clock, History, Truck, Factory } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { Card, CardHeader, CardBody, PageHeader, STAT_GROUP, Stat } from "@/components/ui";
import { BarList, SERIES } from "@/components/bars";
import { stockSummary, stockBy } from "@/server/queries/inventory";
import { fmtMt, fmtInr, cn } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function Reports() {
  const user = await requirePagePermission("reports.view");
  const cost = user.permissions.has("inventory.cost");
  const [summary, byCat, byWh, byGrade, bySpec, bySupplier] = await Promise.all([
    stockSummary(), stockBy("category"), stockBy("warehouse"), stockBy("grade", undefined, 10), stockBy("spec", undefined, 10), stockBy("supplier", undefined, 10),
  ]);
  const REPORTS = [
    { href: "/reports/movement", icon: Truck, title: "Inward & outward", text: "What came in and went out, by month, customer and supplier." },
    ...(cost ? [{ href: "/reports/valuation", icon: IndianRupee, title: "Stock valuation", text: "Value of stock on hand by warehouse and category." }] : []),
    { href: "/inventory/aging", icon: Clock, title: "Stock aging", text: "How long coils have been sitting, oldest first." },
    { href: "/inventory/history", icon: History, title: "Stock ledger", text: "Every movement of every coil, with export." },
    { href: "/operations/processing?status=COMPLETED", icon: Factory, title: "Processing yield", text: "Completed jobs with output, scrap and loss." },
  ];
  return (
    <>
      <PageHeader title="Reports" description="Where the stock is, what it is worth, and how it moved. Every figure links to the coils behind it." />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Stock on hand" value={fmtMt(summary.total)} sub={`${summary.coils.toLocaleString("en-IN")} coils`} href="/inventory/coils" />
        <Stat label="Available to sell" tone="ok" value={fmtMt(summary.available)} href="/inventory/coils?status=AVAILABLE" />
        <Stat label="Reserved" tone="info" value={fmtMt(summary.reserved)} href="/inventory/reservations" />
        {cost ? <Stat label="Stock value" value={fmtInr(summary.value)} sub={`${summary.costedCoils} coils costed`} href="/reports/valuation" /> : <Stat label="On hold" tone="warn" value={fmtMt(summary.hold)} />}
      </div>
      <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <Link key={r.href} href={r.href} className="group flex items-start gap-3 rounded-[var(--radius-card)] border-2 border-ink bg-surface p-5 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-px">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent"><r.icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="flex items-center justify-between text-[15px] font-extrabold">{r.title}<ArrowRight className="h-4 w-4 text-accent transition-transform group-hover:translate-x-0.5" /></span><span className="mt-0.5 block text-[13px]">{r.text}</span></span>
          </Link>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card><CardHeader title="Stock by category" /><CardBody><BarList data={byCat} hrefFor={(k) => `/inventory/coils?category=${k}`} /></CardBody></Card>
        <Card><CardHeader title="Stock by warehouse" /><CardBody><BarList data={byWh} hrefFor={(k) => `/inventory/warehouses/${k}`} color={SERIES[1]} /></CardBody></Card>
        <Card><CardHeader title="Top grades" /><CardBody><BarList data={byGrade} hrefFor={(k) => `/inventory/coils?grade=${encodeURIComponent(k)}`} /></CardBody></Card>
        <Card><CardHeader title="Top sizes (grade · thickness × width)" /><CardBody><BarList data={bySpec} hrefFor={(k) => { const [t, w, g] = k.split("|"); return `/inventory/coils?tmin=${t}&tmax=${t}&wmin=${w}&wmax=${w}${g && g !== "null" ? `&grade=${encodeURIComponent(g)}` : ""}`; }} color={SERIES[1]} /></CardBody></Card>
        <Card className="xl:col-span-2"><CardHeader title="Stock by supplier" /><CardBody><BarList data={bySupplier} hrefFor={(k) => (k ? `/inventory/coils?supplier=${k}` : "/inventory/coils")} color={SERIES[2]} /></CardBody></Card>
      </div>
      <p className="mt-6 flex items-center gap-2 text-[12.5px] text-muted"><BarChart3 className="h-4 w-4" /> Figures cover coils on hand (excluding dispatched and consumed).</p>
    </>
  );
}
