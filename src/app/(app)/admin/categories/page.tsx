import Link from "next/link";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, CardHeader, PageHeader, Notice } from "@/components/ui";
import { FilterSelect } from "@/components/client/controls";
import { type SP } from "@/components/list";
import { AttributeRow } from "./matrix";

export const metadata = { title: "Category Configuration" };

export default async function CategoryConfig({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("products.manage");
  const sp = await searchParams;
  const [cats, attrs] = await Promise.all([
    db.category.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }], include: { attributes: true, parent: true } }),
    db.attributeDefinition.findMany({ where: { isActive: true }, orderBy: { label: "asc" } }),
  ]);
  const selected = cats.find((c) => c.id === sp.category) ?? cats.find((c) => !c.parentId);
  const inherited = selected?.parentId ? cats.find((c) => c.id === selected.parentId)?.attributes ?? [] : [];
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Category Configuration" }]} title="Category Configuration"
        description="Pick the attributes each category asks for. 'Once per product' is filled in on the product; 'For every coil' is captured when each coil is received."
        actions={<FilterSelect param="category" label="Category" className="min-w-[260px]" options={cats.map((c) => ({ value: c.id, label: c.parent ? `${c.parent.name} › ${c.name}` : c.name }))} />} />
      {attrs.length === 0 && <Notice tone="info" className="mb-6">No attributes defined yet. Create them in <Link href="/admin/product-config" className="font-bold underline">Product Configuration</Link>.</Notice>}
      {selected && (
        <Card>
          <CardHeader title={selected.parent ? `${selected.parent.name} › ${selected.name}` : selected.name} description={inherited.length ? `Also inherits ${inherited.length} attribute(s) from ${selected.parent?.name}` : "Changes save as you click"} />
          <table className="w-full border-collapse">
            <thead className="border-b-2 border-line text-left text-[11px] font-bold uppercase tracking-[0.08em]"><tr><th className="py-3 pl-6">Attribute</th><th className="px-3">Filled in</th><th className="px-3 pr-6">Rule</th></tr></thead>
            <tbody>
              {attrs.map((a) => {
                const ca = selected.attributes.find((x) => x.attributeId === a.id);
                return <AttributeRow key={a.id} categoryId={selected.id} attribute={{ id: a.id, label: a.label, unit: a.unit }} cell={{ enabled: !!ca, scope: ca?.scope ?? "PRODUCT", isRequired: ca?.isRequired ?? false }} />;
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
