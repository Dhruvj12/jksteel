import Link from "next/link";
import { FolderTree, Trash2 } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Badge, Notice } from "@/components/ui";
import { EntityFormButton, type FieldDef } from "@/components/client/entity-form";
import { ConfirmAction } from "@/components/client/dialogs";
import { saveCategoryAction, deleteCategoryAction } from "../catalog-actions";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";

export const metadata = { title: "Categories" };

export default async function Categories() {
  const user = await requirePagePermission("products.view");
  const canManage = user.permissions.has("products.manage");
  const cats = await db.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { productsAsCategory: true, productsAsSubcateg: true, attributes: true } } },
  });
  const stock = await db.$queryRaw<{ id: string; kg: number }[]>`
    SELECT COALESCE(p."subcategoryId", p."categoryId") AS id, SUM(i."currentWeightKg")::float AS kg FROM "InventoryCoil" i JOIN "Product" p ON p.id = i."productId"
    WHERE i.status::text = ANY(${ON_HAND_STATUSES}) GROUP BY 1`;
  const topStock = await db.$queryRaw<{ id: string; kg: number }[]>`
    SELECT p."categoryId" AS id, SUM(i."currentWeightKg")::float AS kg FROM "InventoryCoil" i JOIN "Product" p ON p.id = i."productId"
    WHERE i.status::text = ANY(${ON_HAND_STATUSES}) GROUP BY 1`;
  const sk = new Map(stock.map((s) => [s.id, s.kg]));
  const tk = new Map(topStock.map((s) => [s.id, s.kg]));
  const tops = cats.filter((c) => !c.parentId);
  const fields = (parent?: boolean): FieldDef[] => [
    { name: "name", label: "Name", required: true },
    { name: "code", label: "Code", required: true, hint: "Short unique code, e.g. GI-HDG" },
    ...(parent ? [] : [{ name: "parentId", label: "Parent category", type: "select" as const, options: tops.map((t) => ({ value: t.id, label: t.name })), hint: "Leave empty for a top-level category" }]),
    { name: "hsnCode", label: "Default HSN" },
    { name: "sortOrder", label: "Sort order", type: "number" },
    { name: "description", label: "Description", type: "textarea" },
    { name: "isActive", label: "Active", type: "checkbox" },
  ];
  const mt = (kg?: number) => (kg ? `${(kg / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} MT` : "");
  return (
    <>
      <PageHeader
        title="Categories"
        description="Category → Subcategory → Product → Specification → Coil. Initial structure is derived from the company's public catalogue and is fully editable."
        actions={canManage && <EntityFormButton title="New category" label="New category" variant="primary" fields={fields()} initial={{ isActive: true, sortOrder: 0 }} action={async (v) => { "use server"; return saveCategoryAction(v); }} />}
      />
      {canManage && <Notice tone="neutral" className="mb-4">Attributes for each category (e.g. coating mass for galvanized, core loss for electrical steel) are configured in <Link href="/admin/categories" className="font-medium text-accent underline">Category Configuration</Link>.</Notice>}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {tops.map((t) => {
          const subs = cats.filter((c) => c.parentId === t.id);
          return (
            <Card key={t.id} className={t.isActive ? "" : "opacity-60"}>
              <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2"><FolderTree className="h-4 w-4 text-muted" /><Link href={`/inventory/products?category=${t.id}`} className="font-semibold hover:text-accent">{t.name}</Link>{!t.isActive && <Badge>Inactive</Badge>}</div>
                  <div className="mt-0.5 text-xs text-muted">{t.code}{t.hsnCode ? ` · HSN ${t.hsnCode}` : ""} · {t._count.productsAsCategory} products · {t._count.attributes} attributes {tk.get(t.id) ? `· ${mt(tk.get(t.id))}` : ""}</div>
                </div>
                {canManage && (
                  <div className="flex items-center gap-1">
                    <EntityFormButton title={`Add subcategory to ${t.name}`} label="Sub" size="sm" variant="ghost" fields={fields(true)} initial={{ isActive: true, sortOrder: (subs.length + 1) * 10 }} action={async (v) => { "use server"; return saveCategoryAction({ ...v, parentId: t.id }); }} />
                    <EntityFormButton title={`Edit ${t.name}`} icon="edit" size="sm" variant="ghost" fields={fields()} initial={{ ...t, parentId: t.parentId ?? "" }} action={async (v) => { "use server"; return saveCategoryAction(v, t.id); }} />
                  </div>
                )}
              </div>
              <ul className="divide-y divide-line/60">
                {subs.length === 0 && <li className="px-4 py-3 text-sm text-muted">No subcategories</li>}
                {subs.map((s) => (
                  <li key={s.id} className={`flex items-center justify-between gap-2 px-4 py-1.5 text-sm ${s.isActive ? "" : "opacity-60"}`}>
                    <Link href={`/inventory/products?category=${t.id}&subcategory=${s.id}`} className="min-w-0 truncate text-ink-2 hover:text-accent">{s.name}</Link>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
                      {s._count.productsAsSubcateg > 0 && <span>{s._count.productsAsSubcateg} prod.</span>}
                      {sk.get(s.id) ? <span className="num">{mt(sk.get(s.id))}</span> : null}
                      {canManage && <EntityFormButton title={`Edit ${s.name}`} icon="edit" size="sm" variant="ghost" fields={fields()} initial={{ ...s, parentId: s.parentId ?? "" }} action={async (v) => { "use server"; return saveCategoryAction(v, s.id); }} />}
                      {canManage && s._count.productsAsSubcateg === 0 && <ConfirmAction size="sm" variant="ghost" tone="danger" label={<Trash2 className="h-3.5 w-3.5" />} title={`Delete ${s.name}?`} description="Only unused subcategories can be deleted." confirmLabel="Delete" action={async () => { "use server"; return deleteCategoryAction(s.id); }} />}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          );
        })}
      </div>
    </>
  );
}
