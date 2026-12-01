import { ShieldX } from "lucide-react";
import { Card, EmptyState } from "@/components/ui";

export default async function Forbidden({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState icon={<ShieldX className="h-5 w-5" />} title="You don't have access to this page" description={`Ask an administrator to grant the permission${p ? ` "${p}"` : ""} to your role.`} />
    </Card>
  );
}
