import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

// QR scan target: /c/<CoilID> opens the coil record (sign-in enforced by middleware).
export async function GET(req: Request, { params }: { params: Promise<{ coilNo: string }> }) {
  const user = await getCurrentUser();
  const { coilNo } = await params;
  const url = new URL(req.url);
  if (!user) return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(`/c/${coilNo}`)}`, url));
  const coil = await db.inventoryCoil.findUnique({ where: { coilNo: decodeURIComponent(coilNo) }, select: { id: true } });
  if (!coil) return NextResponse.redirect(new URL(`/inventory/coils?q=${encodeURIComponent(coilNo)}`, url));
  return NextResponse.redirect(new URL(`/inventory/coils/${coil.id}`, url));
}
