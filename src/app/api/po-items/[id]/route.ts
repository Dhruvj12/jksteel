import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { poItemsAsGrnRows } from "@/server/queries/docs";

// Pending purchase-order lines shaped as GRN rows, so receiving against a PO starts pre-filled.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !(user.permissions.has("inward.view") || user.permissions.has("purchase.view"))) return NextResponse.json([], { status: 403 });
  const { id } = await params;
  return NextResponse.json(await poItemsAsGrnRows(id));
}

