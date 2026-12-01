import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { soReservationsAsDispatchRows } from "@/server/queries/docs";

// Coils reserved for a sales order, shaped as dispatch rows (so a dispatch starts from what was reserved).
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !user.permissions.has("dispatch.view")) return NextResponse.json([], { status: 403 });
  const { id } = await params;
  return NextResponse.json(await soReservationsAsDispatchRows(id));
}
