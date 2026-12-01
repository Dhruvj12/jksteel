import { notFound } from "next/navigation";
import { Pencil } from "lucide-react";
import { cn } from "@/lib/utils";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, CardBody, PageHeader, KV, StatusBadge, LinkButton, Stat, DemoTag, STAT_GROUP } from "@/components/ui";
import { Attachments } from "@/components/attachments";
import { CoilTable } from "@/components/coil-table";
import { type SP } from "@/components/list";
import { ConfirmAction } from "@/components/client/dialogs";
import { stockSummary } from "@/server/queries/inventory";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";
import { fmtNum, fmtInr, fmtMt } from "@/lib/utils";
import { setProductStatusAction } from "../../catalog-actions";

export default async function ProductDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const user = await requirePagePermission("products.view");
  const { id } = await params;
  const sp = await searchParams;
  const p = await db.product.findUnique({ where: { id }, include: { category: true, subcategory: true, preferredSupplier: true, preferredMill: true, defaultWarehouse: true, attributeValues: { include: { attribute: true } } } });
  if (!p) notFound();
  const where = { productId: id, status: { in: ON_HAND_STATUSES } };
  const s = await stockSummary(where);
  const canManage = user.permissions.has("products.manage");
  const below = p.reorderLevelKg && s.available < Number(p.reorderLevelKg);
  return (
    <>
      <PageHeader
        breadcrumb={[{ label: "Products", href: "/inventory/products" }, { label: p.sku }]}
        title={<span className="flex items-center gap-2.5">{p.name}<StatusBadge status={p.status} />{p.isDemo && <DemoTag />}</span>}
        description={`${p.sku} · ${p.category.name}${p.subcategory ? ` › ${p.subcategory.name}` : ""}`}
        actions={canManage && <>
          {p.status !== "ARCHIVED" ? (
            <ConfirmAction label="Archive" variant="secondary" title="Archive product" description="Archived products can't be used for new orders or receipts. Existing stock and history stay intact." action={async () => { "use server"; return setProductStatusAction(id, "ARCHIVED"); }} />
          ) : (
            <ConfirmAction label="Restore" variant="secondary" title="Restore product" action={async () => { "use server"; return setProductStatusAction(id, "ACTIVE"); }} />
          )}
          <LinkButton href={`/inventory/products/${id}/edit`} variant="primary"><Pencil className="h-4 w-4" /> Edit</LinkButton>
        </>}
      />
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="On hand" value={fmtMt(s.total)} sub={`${s.coils} coils`} />
        <Stat label="Available" tone={below ? "warn" : "ok"} value={fmtMt(s.available)} sub={p.reorderLevelKg ? `Reorder at ${fmtMt(p.reorderLevelKg)}` : "No reorder level set"} />
        <Stat label="Reserved" tone="info" value={fmtMt(s.reserved)} />
        {user.permissions.has("inventory.cost") ? <Stat label="Stock value" value={fmtInr(s.value)} /> : <Stat label="On hold" value={fmtMt(s.hold)} />}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Specification" />
          <CardBody>
            <KV cols={4} items={[
              ["Form", p.form.replace("_", " ").toLowerCase()], ["Grade", p.grade], ["Standard", p.standard], ["Material", p.materialType],
              ["Steel family", p.steelFamily], ["Base metal", p.baseMetal], ["Coating type", p.coatingType], ["Coating weight", p.coatingWeight],
              ["Surface finish", p.surfaceFinish], ["Thickness", p.thicknessMm ? `${fmtNum(p.thicknessMm, 3)} mm` : null], ["Width", p.widthMm ? `${fmtNum(p.widthMm)} mm` : null], ["Length", p.lengthMm ? `${fmtNum(p.lengthMm)} mm` : null],
              ["Inner dia.", p.innerDiameterMm ? `${fmtNum(p.innerDiameterMm)} mm` : null], ["Outer dia.", p.outerDiameterMm ? `${fmtNum(p.outerDiameterMm)} mm` : null], ["Packaging", p.packaging], ["UoM", [p.uom, p.secondaryUom].filter(Boolean).join(" / ")],
              ...p.attributeValues.map((a) => [a.attribute.label, `${a.value}${a.attribute.unit ? ` ${a.attribute.unit}` : ""}`] as [string, string]),
            ]} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Stocking & sourcing" />
          <CardBody>
            <KV cols={2} items={[
              ["HSN code", p.hsnCode], ["Barcode", p.barcode], ["Preferred supplier", p.preferredSupplier?.name], ["Preferred mill", p.preferredMill?.name],
              ["Default warehouse", p.defaultWarehouse?.name], ["Standard cost", p.standardCostPerKg && user.permissions.has("inventory.cost") ? `${fmtInr(p.standardCostPerKg)}/kg` : null],
              ["Reorder level", p.reorderLevelKg ? fmtMt(p.reorderLevelKg) : null], ["Min / max", [p.minStockKg && fmtMt(p.minStockKg), p.maxStockKg && fmtMt(p.maxStockKg)].filter(Boolean).join(" / ") || null],
              ["Description", p.description], ["Notes", p.notes],
            ]} />
          </CardBody>
        </Card>
      </div>
      <Card className="mt-4">
        <CardHeader title="Coils of this product" description="Physical stock on hand" />
        <CoilTable sp={sp} path={`/inventory/products/${id}`} where={where} showCost={user.permissions.has("inventory.cost")} />
      </Card>
      <div className="mt-4"><Attachments entityType="PRODUCT" entityId={id} title="Product documents" /></div>
    </>
  );
}
