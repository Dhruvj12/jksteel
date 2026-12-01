import Link from "next/link";
import { AlertTriangle, ArrowRight, FileWarning, PackagePlus, Truck, ShieldAlert, Copy, Clock, Factory } from "lucide-react";
import { cn } from "@/lib/utils";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, Stat, LinkButton, Notice, STAT_GROUP } from "@/components/ui";
import { BarList, StateBar, SERIES } from "@/components/bars";
import { FlowChart } from "@/components/charts";
import { WidgetBoard } from "@/components/client/widgets";
import { stockSummary, stockBy, agingBuckets, monthlyFlows, todayFlows, lowStock } from "@/server/queries/inventory";
import { fmtInr, fmtMt, fmtDateTime } from "@/lib/utils";
import { getSettings } from "@/server/services/settings";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const user = await requirePagePermission("dashboard.view");
  const can = (p: string) => user.permissions.has(p);
  const settings = await getSettings();
  const [summary, byCat, byWh, byGrade, aging, flows, today, low, counts, activity, coilCount] = await Promise.all([
    stockSummary(),
    stockBy("category"),
    stockBy("warehouse"),
    stockBy("grade", undefined, 8),
    agingBuckets(settings.alerts.agingBucketsDays),
    monthlyFlows(6),
    todayFlows(),
    lowStock(8),
    Promise.all([
      db.purchaseOrder.count({ where: { status: { in: ["PENDING_APPROVAL", "APPROVED", "ORDERED", "PARTIALLY_RECEIVED"] } } }),
      db.salesOrder.count({ where: { status: { in: ["PENDING_APPROVAL", "CONFIRMED", "PENDING_ALLOCATION", "PARTIALLY_ALLOCATED", "ALLOCATED", "PARTIALLY_DISPATCHED"] } } }),
      db.salesOrder.count({ where: { status: { in: ["CONFIRMED", "PENDING_ALLOCATION", "PARTIALLY_ALLOCATED"] } } }),
      db.eWayBill.count({ where: { status: { in: ["PENDING_VERIFICATION", "EXTRACTION_FAILED", "MATCHED"] } } }),
      db.dispatch.count({ where: { status: { in: ["DRAFT", "READY"] } } }),
      db.processingJob.count({ where: { status: { in: ["DRAFT", "IN_PROGRESS"] } } }),
      db.stockTransfer.count({ where: { status: { in: ["REQUESTED", "IN_TRANSIT"] } } }),
      db.eWayBill.count({ where: { status: "MISMATCHED" } }),
      db.eWayBill.count({ where: { status: "DUPLICATE" } }),
      db.inventoryCoil.count({ where: { status: { in: ["QUALITY_HOLD", "QUARANTINED", "RETURNED"] } } }),
      db.purchaseOrder.count({ where: { status: { in: ["ORDERED", "PARTIALLY_RECEIVED"] }, expectedDate: { lt: new Date() } } }),
      db.stockAdjustment.count({ where: { status: "PENDING" } }),
      db.processingJob.count({ where: { status: "IN_PROGRESS" } }),
    ]),
    db.auditLog.findMany({
      where: { action: { in: ["grn.confirm", "dispatch.confirm", "ewaybill.upload", "processing.complete", "transfer.receive", "adjustment.apply", "return.customer", "return.supplier", "so.confirm", "po.approve"] } },
      orderBy: { seq: "desc" },
      take: 9,
      include: { user: { select: { name: true } } },
    }),
    db.inventoryCoil.count(),
  ]);
  const [pendingPO, openSO, pendingAlloc, ewbPending, dspPending, procOpen, trfOpen, ewbMismatch, ewbDup, qHold, lateReceipts, adjPending, procRunning] = counts;

  const greeting = (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })();
  const queue = [
    { label: "E-Way Bills to verify", n: ewbPending, href: "/operations/eway-bills?status=open", perm: "ewaybill.view" },
    { label: "Dispatches awaiting confirmation", n: dspPending, href: "/operations/dispatches?status=open", perm: "dispatch.view" },
    { label: "Sales orders pending allocation", n: pendingAlloc, href: "/orders/pending", perm: "sales.view" },
    { label: "Open sales orders", n: openSO, href: "/orders/sales?status=open", perm: "sales.view" },
    { label: "Open purchase orders", n: pendingPO, href: "/orders/purchase?status=open", perm: "purchase.view" },
    { label: "Processing jobs open", n: procOpen, href: "/operations/processing?status=open", perm: "processing.view" },
    { label: "Stock transfers open", n: trfOpen, href: "/operations/transfers?status=open", perm: "transfers.view" },
    { label: "Adjustments awaiting approval", n: adjPending, href: "/inventory/adjustments?status=PENDING", perm: "inventory.view" },
  ].filter((x) => can(x.perm));

  const alerts = [
    ...low.map((l) => ({ icon: <AlertTriangle className="h-4 w-4" />, tone: l.critical ? "bad" : "warn", text: `${l.critical ? "Critical" : "Low"} stock: ${l.name}`, sub: `${fmtMt(l.avail)} available · reorder at ${fmtMt(l.reorder ?? l.min ?? 0)}`, href: `/inventory/products/${l.id}` })),
    ewbMismatch && { icon: <FileWarning className="h-4 w-4" />, tone: "bad", text: `${ewbMismatch} E-Way Bill${ewbMismatch > 1 ? "s" : ""} with mismatches`, sub: "Review before confirming dispatch", href: "/operations/eway-bills?status=MISMATCHED" },
    ewbDup && { icon: <Copy className="h-4 w-4" />, tone: "bad", text: `${ewbDup} duplicate E-Way Bill upload${ewbDup > 1 ? "s" : ""}`, sub: "Reject duplicates", href: "/operations/eway-bills?status=DUPLICATE" },
    qHold && { icon: <ShieldAlert className="h-4 w-4" />, tone: "warn", text: `${qHold} coil${qHold > 1 ? "s" : ""} on quality hold / quarantine / returned`, sub: "Inspect and release", href: "/inventory/coils?status=QUALITY_HOLD" },
    lateReceipts && { icon: <Clock className="h-4 w-4" />, tone: "warn", text: `${lateReceipts} purchase order${lateReceipts > 1 ? "s" : ""} past expected delivery`, sub: "Pending receipts", href: "/orders/purchase?status=open" },
    procRunning && { icon: <Factory className="h-4 w-4" />, tone: "info", text: `${procRunning} processing job${procRunning > 1 ? "s" : ""} awaiting completion`, sub: "Record outputs and scrap", href: "/operations/processing?status=IN_PROGRESS" },
    dspPending && { icon: <Truck className="h-4 w-4" />, tone: "info", text: `${dspPending} dispatch${dspPending > 1 ? "es" : ""} pending confirmation`, sub: "Stock is deducted only on confirmation", href: "/operations/dispatches?status=open" },
  ].filter(Boolean) as { icon: React.ReactNode; tone: string; text: string; sub: string; href: string }[];

  const widgets = [
    {
      id: "state", title: "Stock by state", className: "xl:col-span-12",
      node: (
        <Card>
          <CardHeader title="Stock by state" description="Physical stock on hand across all warehouses" actions={<Link href="/inventory" className="text-[13px] font-bold text-accent hover:underline">Inventory overview →</Link>} />
          <CardBody>
            <StateBar parts={[
              { label: "Available", kg: summary.available, color: SERIES[2], href: "/inventory/coils?status=AVAILABLE" },
              { label: "Reserved", kg: summary.reserved, color: SERIES[0], href: "/inventory/reservations" },
              { label: "In processing", kg: summary.processing, color: SERIES[3], href: "/inventory/coils?status=IN_PROCESSING" },
              { label: "In transit", kg: summary.transit, color: "#c4c4c4", href: "/inventory/coils?status=IN_TRANSIT" },
              { label: "Hold / quarantine / returned", kg: summary.hold, color: SERIES[1], href: "/inventory/coils?status=QUALITY_HOLD" },
            ]} />
          </CardBody>
        </Card>
      ),
    },
    { id: "flows", title: "Monthly inward / outward", className: "xl:col-span-7", node: <Card><CardHeader title="Inward vs outward" description="Weight received and dispatched, last 6 months" actions={can("reports.view") && <Link href="/reports/movement" className="text-[13px] font-bold text-accent hover:underline">Report →</Link>} /><CardBody><FlowChart data={flows} /></CardBody></Card> },
    {
      id: "queue", title: "Work queue", className: "xl:col-span-5",
      node: (
        <Card className="h-full">
          <CardHeader title="Work queue" description="What needs attention now" />
          <ul className="divide-y divide-line/70">
            {queue.map((x) => (
              <li key={x.label}>
                <Link href={x.href} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-hover">
                  <span className="text-ink-2">{x.label}</span>
                  <span className="flex items-center gap-2"><span className={`num rounded-md px-1.5 text-[13px] font-semibold ${x.n ? "bg-accent-soft text-accent-ink" : "text-faint"}`}>{x.n}</span><ArrowRight className="h-3.5 w-3.5 text-faint" /></span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ),
    },
    { id: "category", title: "Stock by category", className: "xl:col-span-6", node: <Card><CardHeader title="Stock by category" /><CardBody><BarList data={byCat} hrefFor={(k) => `/inventory/coils?category=${k}`} /></CardBody></Card> },
    { id: "warehouse", title: "Stock by warehouse", className: "xl:col-span-6", node: <Card><CardHeader title="Stock by warehouse" /><CardBody><BarList data={byWh} hrefFor={(k) => `/inventory/warehouses/${k}`} /></CardBody></Card> },
    { id: "grade", title: "Stock by grade", className: "xl:col-span-6", node: <Card><CardHeader title="Top grades" /><CardBody><BarList data={byGrade} hrefFor={(k) => `/inventory/coils?grade=${encodeURIComponent(k)}`} /></CardBody></Card> },
    { id: "aging", title: "Inventory aging", className: "xl:col-span-6", node: <Card><CardHeader title="Inventory aging" description="Days since receipt" actions={<Link href="/inventory/aging" className="text-[13px] font-bold text-accent hover:underline">Details →</Link>} /><CardBody><BarList data={aging} hrefFor={(k) => `/inventory/aging?bucket=${k}`} color={SERIES[3]} /></CardBody></Card> },
    {
      id: "alerts", title: "Alerts", className: "xl:col-span-6",
      node: (
        <Card className="h-full">
          <CardHeader title="Alerts" description={alerts.length ? `${alerts.length} item${alerts.length > 1 ? "s" : ""}` : "All clear"} />
          {alerts.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted">No alerts. Low-stock alerts appear once reorder levels are set on products.</p> : (
            <ul className="divide-y divide-line/70">
              {alerts.slice(0, 10).map((a, i) => (
                <li key={i}>
                  <Link href={a.href} className="flex items-start gap-3 px-4 py-2.5 hover:bg-hover">
                    <span className={`mt-0.5 ${a.tone === "bad" ? "text-bad" : a.tone === "warn" ? "text-warn" : "text-info"}`}>{a.icon}</span>
                    <span className="min-w-0"><span className="block text-sm text-ink">{a.text}</span><span className="block text-xs text-muted">{a.sub}</span></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ),
    },
    {
      id: "activity", title: "Recent activity", className: "xl:col-span-6",
      node: (
        <Card className="h-full">
          <CardHeader title="Recent activity" actions={can("audit.view") && <Link href="/admin/audit" className="text-[13px] font-bold text-accent hover:underline">Audit log →</Link>} />
          {activity.length === 0 ? <p className="px-4 py-8 text-center text-sm text-muted">No activity yet.</p> : (
            <ul className="divide-y divide-line/70">
              {activity.map((a) => (
                <li key={a.id} className="px-4 py-2.5">
                  <div className="text-sm text-ink">{a.summary}</div>
                  <div className="text-xs text-muted">{a.user?.name ?? "System"} · {fmtDateTime(a.createdAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={`${greeting}, ${user.name.split(" ")[0]}`}
        description={new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<>
          {can("inward.create") && <LinkButton href="/operations/inward" variant="secondary"><PackagePlus className="h-4 w-4" /> Record inward</LinkButton>}
          {can("dispatch.create") && <LinkButton href="/operations/dispatches/new" variant="primary"><Truck className="h-4 w-4" /> New dispatch</LinkButton>}
        </>}
      />
      {coilCount === 0 && (
        <Notice tone="info" title="The database is ready for your inventory" className="mb-6">
          No coils have been recorded yet. Start with <Link href="/admin/import" className="font-medium text-accent underline">opening stock</Link> (enter or import your existing coils), then record new receipts through <Link href="/operations/inward" className="font-medium text-accent underline">Inward</Link>.
        </Notice>
      )}
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Total stock" value={fmtMt(summary.total)} sub={`${summary.coils.toLocaleString("en-IN")} coils on hand`} href="/inventory" />
        <Stat label="Available" tone="ok" value={fmtMt(summary.available)} sub="Sellable, unreserved" href="/inventory/coils?status=AVAILABLE" />
        <Stat label="Reserved" tone="info" value={fmtMt(summary.reserved)} sub="For sales orders" href="/inventory/reservations" />
        <Stat label="In processing" tone="violet" value={fmtMt(summary.processing)} href="/inventory/coils?status=IN_PROCESSING" />
        <Stat label="On hold" tone="warn" value={fmtMt(summary.hold)} sub="Quality hold, quarantine" href="/inventory/coils?status=QUALITY_HOLD" />
        {can("inventory.cost") ? <Stat label="Inventory value" value={fmtInr(summary.value)} sub={`${summary.costedCoils} coils costed`} href="/reports/valuation" /> : <Stat label="In transit" value={fmtMt(summary.transit)} href="/operations/transfers" />}
        <Stat label="Inward today" value={fmtMt(today.inwardKg)} sub={`${today.inwardCount} movement(s)`} href="/inventory/history?type=INWARD" />
        <Stat label="Outward today" value={fmtMt(today.outwardKg)} sub={`${dspPending} dispatch(es) pending · ${ewbPending} EWB to verify`} href="/inventory/history?type=OUTWARD" />
      </div>
      <WidgetBoard widgets={widgets} />
    </>
  );
}
