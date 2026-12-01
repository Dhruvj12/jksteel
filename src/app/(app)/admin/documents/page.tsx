import Link from "next/link";
import { Prisma } from "@prisma/client";
import { FileText } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Notice } from "@/components/ui";
import { Toolbar, listParams, type SP } from "@/components/list";
import { SearchBox, FilterSelect, ClearFilters } from "@/components/client/controls";
import { DataList } from "@/components/data-list";
import { getSettings } from "@/server/services/settings";
import { fmtDateTime, titleCase } from "@/lib/utils";

export const metadata = { title: "Document Settings" };

const ENTITY_HREF: Record<string, string> = {
  COIL: "/inventory/coils/", GRN: "/operations/grn/", PO: "/orders/purchase/", SO: "/orders/sales/", DISPATCH: "/operations/dispatches/", EWAY_BILL: "/operations/eway-bills/",
  PROCESSING: "/operations/processing/", CUSTOMER: "/company/customers/", SUPPLIER: "/company/suppliers/", PRODUCT: "/inventory/products/", TRANSFER: "/operations/transfers/", RETURN: "/operations/returns/",
};

/** Library of every stored document, plus a pointer to where document types are configured. */
export default async function Documents({ searchParams }: { searchParams: Promise<SP> }) {
  await requirePagePermission("admin.settings");
  const sp = await searchParams;
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  const where: Prisma.DocumentWhereInput = {
    docType: p.get("type"), entityType: p.get("entity"),
    ...(p.q ? { OR: [{ fileName: ci(p.q) }, { title: ci(p.q) }] } : {}),
  };
  const [rows, total, settings, size] = await Promise.all([
    db.document.findMany({ where, orderBy: { createdAt: "desc" }, skip: p.skip, take: p.pageSize }),
    db.document.count({ where }),
    getSettings(),
    db.document.aggregate({ _sum: { sizeBytes: true }, _count: true }),
  ]);
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Documents" }]} title="Documents"
        description={`${size._count.toLocaleString("en-IN")} files stored privately (${((size._sum.sizeBytes ?? 0) / 1048576).toFixed(1)} MB). Files are only served to signed-in users with permission.`} />
      <Notice tone="info" className="mb-6">Document types and the upload size limit ({settings.documents.maxSizeMb} MB) are set in <Link href="/admin/settings" className="font-bold underline">System Settings</Link>.</Notice>
      <Card>
        <Toolbar count={total} noun="document">
          <SearchBox placeholder="File name or title…" />
          <FilterSelect param="type" label="Type" options={settings.documents.docTypes.map((d) => ({ value: d, label: titleCase(d) }))} />
          <FilterSelect param="entity" label="Attached to" options={Object.keys(ENTITY_HREF).map((e) => ({ value: e, label: titleCase(e) }))} />
          <ClearFilters />
        </Toolbar>
        <DataList rows={rows} total={total} page={p.page} pageSize={p.pageSize} path="/admin/documents" sp={sp}
          empty={{ icon: <FileText className="h-5 w-5" />, title: "No documents", description: "Documents attached to coils, receipts, orders and dispatches appear here." }}
          cols={[
            { label: "Document", render: (d) => <a href={`/api/documents/${d.id}?inline=1`} target="_blank" rel="noreferrer" className="font-bold text-accent hover:underline">{d.title ?? d.fileName}</a> },
            { label: "Type", render: (d) => titleCase(d.docType) },
            { label: "Attached to", render: (d) => d.entityType && d.entityId && ENTITY_HREF[d.entityType] ? <Link href={`${ENTITY_HREF[d.entityType]}${d.entityId}`} className="hover:text-accent">{titleCase(d.entityType)}</Link> : "—" },
            { label: "Size", align: "right", render: (d) => `${Math.max(1, Math.round(d.sizeBytes / 1024)).toLocaleString("en-IN")} KB` },
            { label: "Uploaded", render: (d) => fmtDateTime(d.createdAt) },
          ]} />
      </Card>
    </>
  );
}
