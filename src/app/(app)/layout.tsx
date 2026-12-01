import { requireUser } from "@/lib/auth";
import { NAV } from "@/lib/nav";
import { db } from "@/lib/db";
import { Shell } from "@/components/shell/shell";
import { ChangePasswordScreen } from "@/components/shell/change-password";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (user.mustChangePassword) return <ChangePasswordScreen name={user.name} forced />;
  const nav = NAV.map((g) => ({ ...g, items: g.items.filter((i) => user.permissions.has(i.perm)) })).filter((g) => g.items.length);
  const [pendingEwb, pendingAdj] = await Promise.all([
    user.permissions.has("ewaybill.view") ? db.eWayBill.count({ where: { status: { in: ["PENDING_VERIFICATION", "MISMATCHED", "EXTRACTION_FAILED", "MATCHED", "DUPLICATE"] } } }) : 0,
    user.permissions.has("adjustments.approve") ? db.stockAdjustment.count({ where: { status: "PENDING" } }) : 0,
  ]);
  return (
    <Shell
      nav={nav}
      user={{ name: user.name, email: user.email, role: user.roleName }}
      badges={{ "/operations/eway-bills": pendingEwb, "/inventory/adjustments": pendingAdj }}
      canUploadEwb={user.permissions.has("ewaybill.upload")}
    >
      {children}
    </Shell>
  );
}
