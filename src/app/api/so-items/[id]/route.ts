import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";

// Sales order lines with remaining (unallocated) quantity, for reservation & dispatch pickers.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user || !user.permissions.has("sales.view")) return NextResponse.json([], { status: 403 });
  const { id } = await params;
  const items = await db.salesOrderItem.findMany({ where: { salesOrderId: id }, include: { product: true, reservations: { where: { status: "ACTIVE" } } } });
  return NextResponse.json(items.map((i) => {
    const reserved = i.reservations.reduce((s, r) => s + Number(r.weightKg), 0);
    const open = Number(i.orderedWeightKg) - Number(i.dispatchedWeightKg);
    return {
      id: i.id,
      label: `${i.product.name}${i.grade ? ` · ${i.grade}` : ""}${i.thicknessMm ? ` · ${Number(i.thicknessMm)}×${Number(i.widthMm ?? 0)}` : ""} · open ${open.toLocaleString("en-IN")} kg, reserved ${reserved.toLocaleString("en-IN")} kg`,
      productId: i.productId, grade: i.grade, thicknessMm: i.thicknessMm ? Number(i.thicknessMm) : null, widthMm: i.widthMm ? Number(i.widthMm) : null,
      orderedKg: Number(i.orderedWeightKg), dispatchedKg: Number(i.dispatchedWeightKg), reservedKg: reserved,
    };
  }));
}
