import Link from "next/link";
import { ArrowRight, Users, ShieldCheck, Settings2, FolderTree, Ruler, FileText, FileSpreadsheet, ScrollText, Warehouse, SlidersHorizontal } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHeader, STAT_GROUP, Stat, Notice } from "@/components/ui";
import { getSettings } from "@/server/services/settings";
import { cn } from "@/lib/utils";

export const metadata = { title: "Administration" };

export default async function AdminHome() {
  const user = await requirePagePermission("admin.settings");
  const can = (p: string) => user.permissions.has(p);
  const [users, active, roles, warehouses, settings, audit24] = await Promise.all([
    db.user.count(), db.user.count({ where: { isActive: true } }), db.role.count(), db.warehouse.count({ where: { isActive: true } }), getSettings(),
    db.auditLog.count({ where: { createdAt: { gte: new Date(Date.now() - 86400000) } } }),
  ]);
  const tiles = [
    { href: "/admin/users", icon: Users, title: "Users", text: "Add people, reset passwords, block access", perm: "admin.users" },
    { href: "/admin/roles", icon: ShieldCheck, title: "Roles & permissions", text: "What each role can see and do", perm: "admin.roles" },
    { href: "/admin/settings", icon: Settings2, title: "System settings", text: "Company details, E-Way Bill rules, numbering", perm: "admin.settings" },
    { href: "/admin/import", icon: FileSpreadsheet, title: "Import & opening stock", text: "Bring in coils, products, customers from Excel", perm: "admin.import" },
    { href: "/admin/product-config", icon: SlidersHorizontal, title: "Product configuration", text: "Grades and extra attributes", perm: "products.manage" },
    { href: "/admin/categories", icon: FolderTree, title: "Category configuration", text: "Which attributes each category asks for", perm: "products.manage" },
    { href: "/company/warehouses", icon: Warehouse, title: "Warehouses & locations", text: "Stocking points and storage bays", perm: "warehouses.manage" },
    { href: "/admin/units", icon: Ruler, title: "Units", text: "kg, MT, pieces and conversions", perm: "admin.settings" },
    { href: "/admin/documents", icon: FileText, title: "Documents", text: "Every stored file", perm: "admin.settings" },
    { href: "/admin/audit", icon: ScrollText, title: "Audit log", text: "Who changed what, and when", perm: "audit.view" },
  ].filter((t) => can(t.perm));
  return (
    <>
      <PageHeader title="Administration" description="Set up the system and control who can do what." />
      {!settings.company.gstin && <Notice tone="warn" className="mb-6">The company GSTIN is not set. Add it in <Link href="/admin/settings" className="font-bold underline">System Settings</Link> so E-Way Bills can be checked properly.</Notice>}
      <div className={cn(STAT_GROUP, "md:grid-cols-4")}>
        <Stat label="Users" value={users} sub={`${active} active`} href="/admin/users" />
        <Stat label="Roles" value={roles} href="/admin/roles" />
        <Stat label="Active warehouses" value={warehouses} href="/company/warehouses" />
        <Stat label="Changes, last 24 h" value={audit24} href="/admin/audit" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <Link key={t.href} href={t.href} className="group flex items-start gap-3 rounded-[var(--radius-card)] border-2 border-ink bg-surface p-5 shadow-[var(--shadow-card)] transition-transform hover:-translate-y-px">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-tint text-accent"><t.icon className="h-5 w-5" /></span>
            <span className="min-w-0 flex-1"><span className="flex items-center justify-between text-[15px] font-extrabold">{t.title}<ArrowRight className="h-4 w-4 text-accent transition-transform group-hover:translate-x-0.5" /></span><span className="mt-0.5 block text-[13px]">{t.text}</span></span>
          </Link>
        ))}
      </div>
    </>
  );
}
