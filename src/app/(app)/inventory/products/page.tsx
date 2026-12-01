import Link from "next/link";
import { Prisma } from "@prisma/client";
import { Package, Plus } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, LinkButton, Table, THead, TH, TR, TD, StatusBadge, EmptyState, Weight, DemoTag } from "@/components/ui";
import { Toolbar, Pagination, SortHeader, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { fmtNum } from "@/lib/utils";
import { ON_HAND_STATUSES } from "@/server/services/inventory-core";

export const metadata = { title: "Products" };

export default async function Products({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requirePagePermission("products.view");
  const sp = await searchParams;
  const p = listParams(sp, { sort: "name", dir: "asc" });
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.ProductWhereInput = {
    status: (p.get("status") as Prisma.ProductWhereInput["status"]) ?? { not: "ARCHIVED" },
    categoryId: p.get("category"),
    subcategoryId: p.get("subcategory"),
    form: p.get("form") as Prisma.ProductWhereInput["form"],
    ...(p.q ? { OR: [{ name: ci(p.q) }, { sku: ci(p.q) }, { grade: ci(p.q) }, { hsnCode: ci(p.q) }, { description: ci(p.q) }] } : {}),
  };
  const sortField = ({ name: "name", sku: "sku", grade: "grade", updated: "updatedAt" } as Record<string, string>)[p.sort ?? "name"] ?? "name";
  const [rows, total, categories, subcats] = await Promise.all([
    db.product.findMany({ where, include: { category: true, subcategory: true }, orderBy: { [sortField]: p.dir }, skip: p.skip, take: p.pageSize }),
    db.product.count({ where }),
    db.category.findMany({ where: { parentId: null }, orderBy: { sortOrder: "asc" } }),
    p.get("category") ? db.category.findMany({ where: { parentId: p.get("category") }, orderBy: { sortOrder: "asc" } }) : Promise.resolve([]),
  ]);
  const stock = await db.inventoryCoil.groupBy({ by: ["productId"], where: { productId: { in: rows.map((r) => r.id) }, status: { in: ON_HAND_STATUSES } }, _sum: { currentWeightKg: true, reservedWeightKg: true }, _count: true });
  const sm = new Map(stock.map((s) => [s.productId, s]));
  const canManage = user.permissions.has("products.manage");
  const sh = (f: string, l: string) => <SortHeader path="/inventory/products" sp={sp} field={f} current={p.sort} dir={p.dir}>{l}</SortHeader>;
  return (
    <>
      <PageHeader
        title="Products"
        description="The product master. Each product defines a specification family; physical stock is tracked per coil against it."
        actions={canManage && <LinkButton href="/inventory/products/new" variant="primary"><Plus className="h-4 w-4" /> New product</LinkButton>}
      />
      <Card>
        <Toolbar count={total} noun="product">
          <SearchBox placeholder="Name, SKU, grade, HSN…" />
          <FilterSelect param="category" label="Category" options={categories.map((c) => ({ value: c.id, label: c.name }))} />
          {subcats.length > 0 && <FilterSelect param="subcategory" label="Subcategory" options={subcats.map((c) => ({ value: c.id, label: c.name }))} />}
          <FilterSelect param="form" label="Form" options={["COIL", "SLIT_COIL", "SHEET", "STRIP", "TAPE", "PLATE", "OTHER"].map((f) => ({ value: f, label: f.replace("_", " ").toLowerCase() }))} />
          <FilterSelect param="status" label="Status" options={[{ value: "ACTIVE", label: "Active" }, { value: "INACTIVE", label: "Inactive" }, { value: "ARCHIVED", label: "Archived" }]} />
          <ClearFilters />
        </Toolbar>
        {total === 0 ? (
          p.q || p.get("category") || p.get("form") || p.get("status")
          ? <EmptyState icon={<Package className="h-5 w-5" />} title="No products match" description="Try a shorter search (e.g. just the grade) or remove a filter. Archived products only show with Status: Archived." action={<LinkButton href="/inventory/products" variant="secondary" scroll={false}>Clear filters</LinkButton>} />
          : <EmptyState icon={<Package className="h-5 w-5" />} title="No products yet" description="Create products for the material you stock, e.g. “HDG Coil DX51D Z275”. Categories and grades are pre-configured from the public catalogue." action={canManage && <LinkButton href="/inventory/products/new" variant="primary"><Plus className="h-4 w-4" /> New product</LinkButton>} />
        ) : (
          <>
            <Table>
              <THead><tr>{sh("name", "Product")}{sh("sku", "SKU")}<TH>Category</TH>{sh("grade", "Grade")}<TH align="right">Thk × Width</TH><TH>Form</TH><TH>HSN</TH><TH align="right">On hand</TH><TH align="right">Coils</TH><TH>Status</TH></tr></THead>
              <tbody>
                {rows.map((r) => {
                  const s = sm.get(r.id);
                  return (
                    <TR key={r.id}>
                      <TD><Link href={`/inventory/products/${r.id}`} className="font-medium text-ink hover:text-accent">{r.name}</Link>{r.isDemo && <span className="ml-1.5"><DemoTag /></span>}</TD>
                      <TD mono className="text-muted">{r.sku}</TD>
                      <TD className="text-ink-2">{r.category.name}{r.subcategory && <span className="text-muted"> › {r.subcategory.name}</span>}</TD>
                      <TD>{r.grade ?? "—"}</TD>
                      <TD align="right">{r.thicknessMm ? `${fmtNum(r.thicknessMm, 3)} × ${fmtNum(r.widthMm)}` : "—"}</TD>
                      <TD className="text-muted">{r.form.replace("_", " ").toLowerCase()}</TD>
                      <TD className="text-muted">{r.hsnCode ?? "—"}</TD>
                      <TD align="right"><Weight kg={Number(s?._sum.currentWeightKg ?? 0)} compact /></TD>
                      <TD align="right">{s?._count ?? 0}</TD>
                      <TD><StatusBadge status={r.status} /></TD>
                    </TR>
                  );
                })}
              </tbody>
            </Table>
            <Pagination path="/inventory/products" sp={sp} page={p.page} pageSize={p.pageSize} total={total} />
          </>
        )}
      </Card>
    </>
  );
}
