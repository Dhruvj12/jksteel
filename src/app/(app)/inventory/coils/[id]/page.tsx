import Link from "next/link";
import { notFound } from "next/navigation";
import { GitBranch, Printer, ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, Weight, Table, THead, TH, TR, TD, DemoTag, Badge, Notice, buttonClass } from "@/components/ui";
import { Attachments } from "@/components/attachments";
import { coilGenealogy } from "@/server/services/processing";
import { MOVEMENT_LABEL } from "@/server/queries/inventory";
import { fmtDate, fmtDateTime, fmtNum, fmtInr, daysSince } from "@/lib/utils";
import { CoilActions } from "./coil-actions";
import { CopyButton } from "@/components/client/copy-button";
import { ReservationRowActions } from "../../reservations/row-actions";

export default async function CoilDetail({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePagePermission("inventory.view");
  const { id } = await params;
  const c = await db.inventoryCoil.findUnique({
    where: { id },
    include: {
      product: { include: { category: true, subcategory: true } },
      warehouse: true,
      location: true,
      supplier: true,
      mill: true,
      purchaseOrder: true,
      grnItem: { include: { grn: true } },
      parentCoil: true,
      sourceJob: true,
      attributeValues: { include: { attribute: true } },
      reservations: { orderBy: { reservedAt: "desc" }, include: { salesOrder: { include: { customer: true } } } },
      dispatchItems: { include: { dispatch: { include: { customer: true, ewayBill: true } } } },
      processingInputs: { include: { job: true } },
      adjustments: { orderBy: { createdAt: "desc" } },
      movements: { orderBy: { seq: "desc" }, include: { user: { select: { name: true } }, warehouse: { select: { code: true } } } },
    },
  });
  if (!c) notFound();
  const genealogy = await coilGenealogy(c.id);
  const scrap = await db.scrapRecord.aggregate({ where: { coilId: c.id }, _sum: { weightKg: true } });
  const cur = Number(c.currentWeightKg);
  const res = Number(c.reservedWeightKg);
  const sellable = ["AVAILABLE", "RESERVED", "PARTIALLY_CONSUMED"].includes(c.status) && c.qualityStatus === "OK";
  const avail = sellable ? cur - res : 0;
  const pct = Math.max(0, Math.min(100, (cur / Number(c.originalWeightKg)) * 100));
  const can = (p: string) => user.permissions.has(p);
  const locations = await db.location.findMany({ where: { warehouseId: c.warehouseId, isActive: true }, orderBy: { code: "asc" } });

  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Inventory", href: "/inventory" }, { label: "Coil Registry", href: "/inventory/coils" }, { label: c.coilNo }]}
        title={<span className="flex flex-wrap items-center gap-2.5"><span className="flex items-center gap-0.5"><span className="num">{c.coilNo}</span><CopyButton value={c.coilNo} label="Copy Coil ID" /></span><StatusBadge status={c.status} />{c.qualityStatus !== "OK" && <StatusBadge status={c.qualityStatus} />}{c.isOpeningStock && <Badge tone="neutral">Opening stock</Badge>}{c.isDemo && <DemoTag />}</span>}
        description={`${c.product.name} · ${c.product.subcategory?.name ?? c.product.category.name}`}
        actions={<>
          <Link href={`/inventory/labels?ids=${c.id}`} target="_blank" className={buttonClass("secondary")}><Printer className="h-4 w-4" /> Label</Link>
          <CoilActions
            coil={{ id: c.id, coilNo: c.coilNo, status: c.status, qualityStatus: c.qualityStatus, currentWeightKg: cur, locationId: c.locationId, grade: c.grade, thicknessMm: c.thicknessMm ? Number(c.thicknessMm) : null, widthMm: c.widthMm ? Number(c.widthMm) : null, lengthMm: c.lengthMm ? Number(c.lengthMm) : null, coating: c.coating, surfaceFinish: c.surfaceFinish, supplierCoilNo: c.supplierCoilNo, heatNo: c.heatNo, batchNo: c.batchNo, lotNo: c.lotNo, costPerKg: c.costPerKg ? Number(c.costPerKg) : null, remarks: c.remarks, availableKg: avail, productId: c.productId }}
            locations={locations.map((l) => ({ value: l.id, label: `${l.code} · ${l.name}` }))}
            perms={{ edit: can("inventory.edit"), adjust: can("adjustments.create"), reserve: can("reservations.manage"), cost: can("inventory.cost") }}
          />
        </>}
      />

      {c.status === "IN_TRANSIT" && <Notice tone="info" className="mb-4">This coil is in transit on a stock transfer. It remains counted at {c.warehouse.name} until received.</Notice>}

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card className="p-4"><div className="text-[12px] font-medium text-muted">Original weight</div><div className="mt-1 text-xl font-semibold"><Weight kg={Number(c.originalWeightKg)} /></div></Card>
        <Card className="p-4">
          <div className="text-[12px] font-medium text-muted">Remaining</div>
          <div className="mt-1 text-xl font-semibold"><Weight kg={cur} /></div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} /></div>
        </Card>
        <Card className="p-4"><div className="text-[12px] font-medium text-muted">Reserved</div><div className="mt-1 text-xl font-semibold"><Weight kg={res} /></div></Card>
        <Card className="p-4"><div className="text-[12px] font-medium text-muted">Available to sell</div><div className="mt-1 text-xl font-semibold text-ok"><Weight kg={avail} /></div></Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <Card>
            <CardHeader title="Specification" />
            <CardBody>
              <KV cols={4} items={[
                ["Product", <Link key="p" href={`/inventory/products/${c.productId}`} className="text-accent hover:underline">{c.product.name}</Link>],
                ["SKU", c.product.sku],
                ["Grade", c.grade],
                ["Standard", c.product.standard],
                ["Thickness", c.thicknessMm ? `${fmtNum(c.thicknessMm, 3)} mm` : null],
                ["Width", c.widthMm ? `${fmtNum(c.widthMm, 2)} mm` : null],
                ["Length", c.lengthMm ? `${fmtNum(c.lengthMm, 2)} mm` : null],
                ["Coating", c.coating],
                ["Surface finish", c.surfaceFinish],
                ["Inner dia.", c.innerDiameterMm ? `${fmtNum(c.innerDiameterMm)} mm` : null],
                ["Outer dia.", c.outerDiameterMm ? `${fmtNum(c.outerDiameterMm)} mm` : null],
                ["Pieces", c.pieces],
                ...c.attributeValues.map((a) => [a.attribute.label, `${a.value}${a.attribute.unit ? ` ${a.attribute.unit}` : ""}`] as [string, string]),
              ]} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Source & traceability" />
            <CardBody>
              <KV cols={4} items={[
                ["Supplier", c.supplier ? <Link key="s" href={`/company/suppliers/${c.supplier.id}`} className="text-accent hover:underline">{c.supplier.name}</Link> : null],
                ["Mill", c.mill?.name],
                ["Purchase order", c.purchaseOrder ? <Link key="po" href={`/orders/purchase/${c.purchaseOrder.id}`} className="text-accent hover:underline">{c.purchaseOrder.poNo}</Link> : null],
                ["GRN", c.grnItem ? <Link key="g" href={`/operations/grn/${c.grnItem.grn.id}`} className="text-accent hover:underline">{c.grnItem.grn.grnNo}</Link> : null],
                ["Supplier invoice", c.supplierInvoiceNo],
                ["Supplier coil no.", c.supplierCoilNo],
                ["Heat no.", c.heatNo],
                ["Batch / lot", [c.batchNo, c.lotNo].filter(Boolean).join(" / ") || null],
                ["Parent coil", c.parentCoil ? <Link key="pc" href={`/inventory/coils/${c.parentCoil.id}`} className="num text-accent hover:underline">{c.parentCoil.coilNo}</Link> : null],
                ["From processing job", c.sourceJob ? <Link key="j" href={`/operations/processing/${c.sourceJob.id}`} className="text-accent hover:underline">{c.sourceJob.jobNo}</Link> : null],
                ["Received", `${fmtDate(c.receivedAt)} (${daysSince(c.receivedAt)} days)`],
                ["Location", `${c.warehouse.name}${c.location ? ` / ${c.location.code} · ${c.location.name}` : ""}`],
                ...(can("inventory.cost") ? [["Cost / kg", c.costPerKg ? fmtInr(c.costPerKg) : null], ["Stock value", c.costPerKg ? fmtInr(cur * Number(c.costPerKg)) : null]] as [string, string | null][] : []),
                ["Scrap recorded", scrap._sum.weightKg ? <Weight key="sc" kg={Number(scrap._sum.weightKg)} /> : null],
                ["Remarks", c.remarks],
              ]} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Inventory history" description="Immutable movement ledger for this coil, newest first" />
            <Table>
              <THead><tr><TH>When</TH><TH>Movement</TH><TH align="right">Change</TH><TH align="right">Before</TH><TH align="right">After</TH><TH align="right">Reserved</TH><TH>Status</TH><TH>Reference</TH><TH>By</TH></tr></THead>
              <tbody>
                {c.movements.map((m) => {
                  const q = Number(m.quantityKg);
                  return (
                    <TR key={m.id}>
                      <TD className="whitespace-nowrap text-muted">{fmtDateTime(m.createdAt)}</TD>
                      <TD>
                        <div className="flex items-center gap-1.5 font-medium">{q > 0 ? <ArrowDownRight className="h-3.5 w-3.5 text-ok" /> : q < 0 ? <ArrowUpRight className="h-3.5 w-3.5 text-bad" /> : <Minus className="h-3.5 w-3.5 text-faint" />}{MOVEMENT_LABEL[m.type]}</div>
                        {m.notes && <div className="max-w-[280px] truncate text-xs text-muted" title={m.notes}>{m.notes}</div>}
                      </TD>
                      <TD align="right" className={q > 0 ? "text-ok" : q < 0 ? "text-bad" : "text-faint"}>{q === 0 ? "—" : `${q > 0 ? "+" : ""}${q.toLocaleString("en-IN", { maximumFractionDigits: 3 })}`}</TD>
                      <TD align="right" className="text-muted">{fmtNum(m.beforeWeightKg, 3)}</TD>
                      <TD align="right">{fmtNum(m.afterWeightKg, 3)}</TD>
                      <TD align="right" className="text-muted">{Number(m.beforeReservedKg) !== Number(m.afterReservedKg) ? `${fmtNum(m.beforeReservedKg)} → ${fmtNum(m.afterReservedKg)}` : fmtNum(m.afterReservedKg)}</TD>
                      <TD className="whitespace-nowrap text-xs text-muted">{m.beforeStatus && m.beforeStatus !== m.afterStatus ? `${m.beforeStatus.toLowerCase().replace(/_/g, " ")} → ` : ""}{m.afterStatus?.toLowerCase().replace(/_/g, " ")}</TD>
                      <TD className="whitespace-nowrap">{m.refNo ? <RefLink type={m.refType} id={m.refId} no={m.refNo} /> : <span className="text-faint">—</span>}{m.documentRef && <div className="text-xs text-muted">{m.documentRef}</div>}</TD>
                      <TD className="whitespace-nowrap text-muted">{m.user?.name ?? "System"}</TD>
                    </TR>
                  );
                })}
              </tbody>
            </Table>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title={<span className="flex items-center gap-1.5"><GitBranch className="h-4 w-4 text-muted" /> Genealogy</span>} description="Parent and derived coils" />
            <CardBody>
              {genealogy.ancestors.length === 0 && genealogy.descendants.length === 0 ? (
                <p className="text-sm text-muted">Original coil. No parent and no derived coils.</p>
              ) : (
                <div className="text-sm">
                  {genealogy.ancestors.map((a, i) => (
                    <div key={a.id} style={{ paddingLeft: i * 14 }} className="py-0.5"><Link href={`/inventory/coils/${a.id}`} className="num text-[12.5px] text-accent hover:underline">{a.coilNo}</Link> <span className="text-xs text-faint">{i === 0 ? "origin" : "parent"}</span></div>
                  ))}
                  {genealogy.ancestors.length === 0 && <div className="py-0.5 num text-[12.5px] font-semibold">{c.coilNo} <span className="font-sans text-xs font-normal text-faint">this coil</span></div>}
                  <Tree nodes={genealogy.descendants} depth={genealogy.ancestors.length ? 1 : 1} current={c.id} />
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Reservations" description={`${c.reservations.filter((r) => r.status === "ACTIVE").length} active`} />
            {c.reservations.length === 0 ? <p className="px-4 py-4 text-sm text-muted">Not reserved.</p> : (
              <ul className="divide-y divide-line/70">
                {c.reservations.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <div className="min-w-0">
                      <Link href={`/orders/sales/${r.salesOrderId}`} className="font-medium text-accent hover:underline">{r.salesOrder.soNo}</Link>
                      <div className="truncate text-xs text-muted">{r.salesOrder.customer.name} · {fmtDate(r.reservedAt)}</div>
                    </div>
                    <div className="flex items-center gap-2"><Weight kg={Number(r.weightKg)} /><StatusBadge status={r.status} />{r.status === "ACTIVE" && can("reservations.manage") && <ReservationRowActions id={r.id} weightKg={Number(r.weightKg)} />}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Dispatches" />
            {c.dispatchItems.length === 0 ? <p className="px-4 py-4 text-sm text-muted">Not dispatched.</p> : (
              <ul className="divide-y divide-line/70">
                {c.dispatchItems.map((d) => (
                  <li key={d.id} className="px-4 py-2.5 text-sm">
                    <div className="flex items-center justify-between"><Link href={`/operations/dispatches/${d.dispatchId}`} className="font-medium text-accent hover:underline">{d.dispatch.dispatchNo}</Link><StatusBadge status={d.dispatch.status} /></div>
                    <div className="text-xs text-muted">{d.dispatch.customer.name} · <Weight kg={Number(d.actualWeightKg ?? d.plannedWeightKg)} />{d.dispatch.ewayBill?.ewbNo ? ` · EWB ${d.dispatch.ewayBill.ewbNo}` : ""}</div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Processing" />
            {c.processingInputs.length === 0 && !c.sourceJob ? <p className="px-4 py-4 text-sm text-muted">No processing recorded.</p> : (
              <ul className="divide-y divide-line/70">
                {c.sourceJob && <li className="px-4 py-2.5 text-sm">Produced by <Link href={`/operations/processing/${c.sourceJob.id}`} className="text-accent hover:underline">{c.sourceJob.jobNo}</Link> ({c.sourceJob.processType.replace("_", " ").toLowerCase()})</li>}
                {c.processingInputs.map((p) => (
                  <li key={p.id} className="flex items-center justify-between px-4 py-2.5 text-sm">
                    <span>Input to <Link href={`/operations/processing/${p.jobId}`} className="text-accent hover:underline">{p.job.jobNo}</Link></span>
                    <span className="flex items-center gap-2">{p.consumedWeightKg && <Weight kg={Number(p.consumedWeightKg)} />}<StatusBadge status={p.job.status} /></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {c.adjustments.length > 0 && (
            <Card>
              <CardHeader title="Adjustments" />
              <ul className="divide-y divide-line/70">
                {c.adjustments.map((a) => (
                  <li key={a.id} className="px-4 py-2.5 text-sm">
                    <div className="flex items-center justify-between"><Link href={`/inventory/adjustments?q=${a.adjustmentNo}`} className="font-medium text-accent hover:underline">{a.adjustmentNo}</Link><StatusBadge status={a.status} /></div>
                    <div className="text-xs text-muted">{a.reason.replace(/_/g, " ").toLowerCase()}: {fmtNum(a.oldWeightKg)} → {fmtNum(a.newWeightKg)} kg</div>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Attachments entityType="COIL" entityId={c.id} title="Certificates & documents" defaultDocType="MTC" />
        </div>
      </div>
    </>
  );
}

function RefLink({ type, id, no }: { type: string | null; id: string | null; no: string }) {
  const map: Record<string, string> = { GRN: "/operations/grn/", DISPATCH: "/operations/dispatches/", PROCESSING: "/operations/processing/", TRANSFER: "/operations/transfers/", SALES_ORDER: "/orders/sales/", RETURN: "/operations/returns/" };
  if (type === "ADJUSTMENT") return <Link href={`/inventory/adjustments?q=${no}`} className="text-accent hover:underline">{no}</Link>;
  const base = type ? map[type] : undefined;
  return base && id ? <Link href={`${base}${id}`} className="text-accent hover:underline">{no}</Link> : <span>{no}</span>;
}

type Node = { id: string; coilNo: string; status: string; currentWeightKg: number; originalWeightKg: number; widthMm: number | null; children: Node[] };
function Tree({ nodes, depth, current }: { nodes: Node[]; depth: number; current: string }) {
  return (
    <>
      {nodes.map((n) => (
        <div key={n.id}>
          <div style={{ paddingLeft: depth * 14 }} className="flex items-center gap-1.5 py-0.5">
            <span className="text-faint">└</span>
            <Link href={`/inventory/coils/${n.id}`} className={`num text-[12.5px] hover:underline ${n.id === current ? "font-semibold text-ink" : "text-accent"}`}>{n.coilNo}</Link>
            <span className="text-xs text-muted">{n.widthMm ? `${n.widthMm} mm · ` : ""}{n.currentWeightKg.toLocaleString("en-IN")} kg</span>
            <StatusBadge status={n.status} />
          </div>
          <Tree nodes={n.children} depth={depth + 1} current={current} />
        </div>
      ))}
    </>
  );
}
