import { requireUser } from "@/lib/auth";
import { Card, CardHeader, CardBody, PageHeader, KV } from "@/components/ui";
import { ChangePasswordForm } from "@/components/shell/change-password";

export const metadata = { title: "My account" };

export default async function Account() {
  const u = await requireUser();
  return (
    <>
      <PageHeader title="My account" description="Your sign-in details. Changing your password signs you out on every other device." />
      <div className="grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="You" />
          <CardBody><KV cols={1} items={[["Name", u.name], ["Email (sign-in ID)", u.email], ["Role", u.roleName], ["Permissions", `${u.permissions.size} granted by your role`]]} /></CardBody>
        </Card>
        <Card>
          <CardHeader title="Change password" description="At least 10 characters, with letters and numbers" />
          <CardBody><ChangePasswordForm /></CardBody>
        </Card>
      </div>
    </>
  );
}
