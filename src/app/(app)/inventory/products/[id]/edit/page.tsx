import { notFound } from "next/navigation";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/ui";
import { ProductForm } from "../../product-form";
import { productFormData } from "../../form-data";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  await requirePagePermission("products.manage");
  const { id } = await params;
  const p = await db.product.findUnique({ where: { id }, include: { attributeValues: true } });
  if (!p) notFound();
  const d = await productFormData();
  const initial: Record<string, string> = {};
  for (const [k, v] of Object.entries(p)) {
    if (v === null || v === undefined || typeof v === "object" && !("toFixed" in (v as object))) continue;
    initial[k] = String(v);
  }
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Products", href: "/inventory/products" }, { label: p.sku, href: `/inventory/products/${id}` }, { label: "Edit" }]} title={`Edit ${p.name}`} />
      <ProductForm id={id} initial={initial} initialAttributes={Object.fromEntries(p.attributeValues.map((a) => [a.attributeId, a.value]))} {...d} />
    </>
  );
}
