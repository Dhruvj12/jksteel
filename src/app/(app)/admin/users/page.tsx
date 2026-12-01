import { requirePagePermission } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, PageHeader, Table, THead, TH, TR, TD, Badge } from "@/components/ui";
import { ConfirmAction } from "@/components/client/dialogs";
import { fmtDateTime } from "@/lib/utils";
import { unlockUserAction, signOutUserAction } from "../actions";
import { UserForm, ResetPassword } from "./user-actions";

export const metadata = { title: "Users" };

export default async function Users() {
  const me = await requirePagePermission("admin.users");
  const [users, roles] = await Promise.all([
    db.user.findMany({ include: { role: true }, orderBy: [{ isActive: "desc" }, { name: "asc" }] }),
    db.role.findMany({ orderBy: { name: "asc" } }),
  ]);
  const roleOpts = roles.map((r) => ({ value: r.id, label: r.name }));
  return (
    <>
      <PageHeader breadcrumb={[{ label: "Administration", href: "/admin" }, { label: "Users" }]} title="Users" description="Everyone who can sign in. What each person can do comes from their role." actions={<UserForm roles={roleOpts} />} />
      <Card>
        <Table>
          <THead><tr><TH>Name</TH><TH>Email</TH><TH>Role</TH><TH>Last sign-in</TH><TH>Status</TH><TH /></tr></THead>
          <tbody>{users.map((u) => {
            const locked = u.lockedUntil && u.lockedUntil > new Date();
            return (
              <TR key={u.id}>
                <TD><span className="font-bold">{u.name}</span>{u.id === me.id && <Badge tone="accent" className="ml-2">You</Badge>}{u.phone && <div className="text-[12px] text-muted">{u.phone}</div>}</TD>
                <TD>{u.email}</TD>
                <TD className="font-semibold">{u.role.name}</TD>
                <TD>{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : <span className="text-muted">Never</span>}</TD>
                <TD className="space-x-1">
                  {!u.isActive ? <Badge dot>Inactive</Badge> : locked ? <Badge tone="bad" dot>Locked</Badge> : <Badge tone="ok" dot>Active</Badge>}
                  {u.mustChangePassword && u.isActive && <Badge tone="warn">Must change password</Badge>}
                </TD>
                <TD align="right">
                  <span className="inline-flex flex-wrap justify-end gap-1">
                    {locked && <ConfirmAction size="sm" variant="ghost" label="Unlock" title={`Unlock ${u.name}?`} description="Clears the failed sign-in counter." action={async () => { "use server"; return unlockUserAction(u.id); }} />}
                    {u.id !== me.id && <ConfirmAction size="sm" variant="ghost" label="Sign out everywhere" title={`Sign ${u.name} out?`} description="Ends their sessions on every device." action={async () => { "use server"; return signOutUserAction(u.id); }} />}
                    {u.id !== me.id && <ResetPassword id={u.id} email={u.email} />}
                    <UserForm roles={roleOpts} user={{ id: u.id, name: u.name, email: u.email, phone: u.phone ?? "", roleId: u.roleId, isActive: u.isActive }} />
                  </span>
                </TD>
              </TR>
            );
          })}</tbody>
        </Table>
      </Card>
    </>
  );
}
