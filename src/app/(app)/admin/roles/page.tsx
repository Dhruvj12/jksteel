import { Trash2 } from "lucide-react";
import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, Badge } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { PERMISSION_GROUPS, ALL_PERMISSIONS } from "@/lib/permissions";
import { deleteRoleAction } from "../actions";
import { RoleEditor } from "./role-editor";

export const metadata = { title: "Roles & Permissions" };

export default async function Roles() {
  await requirePagePermission("admin.roles");
  const roles = await db.role.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Roles & Permissions" }]} title="Roles & Permissions"
        description="A role is a set of permissions. Give each user one role; changes apply on their next click." actions={<RoleEditor groups={PERMISSION_GROUPS} />} />
      <Card>
        <Table>
          <THead><tr><TH>Role</TH><TH>What it is for</TH><TH align="right">Permissions</TH><TH align="right">Users</TH><TH /></tr></THead>
          <tbody>{roles.map((r) => {
            const sa = r.name === "Super Admin";
            return (
              <TR key={r.id}>
                <TD className="font-bold">{r.name}{r.isSystem && <Badge className="ml-2">System</Badge>}</TD>
                <TD className="max-w-[420px]">{r.description}</TD>
                <TD align="right">{r.permissions.length} / {ALL_PERMISSIONS.length}</TD>
                <TD align="right">{r._count.users}</TD>
                <TD align="right"><span className="inline-flex gap-1">
                  {!sa && !r.isSystem && <ConfirmAction size="sm" variant="ghost" tone="danger" label={<Trash2 className="h-3.5 w-3.5" />} title={`Delete ${r.name}?`} disabled={r._count.users > 0} disabledReason="Users still have this role. Reassign them first." confirmLabel="Delete" action={async () => { "use server"; return deleteRoleAction(r.id); }} />}
                  <RoleEditor groups={PERMISSION_GROUPS} role={{ id: r.id, name: r.name, description: r.description, permissions: r.permissions }} locked={sa} />
                </span></TD>
              </TR>
            );
          })}</tbody>
        </Table>
      </Card>
    </>
  );
}
