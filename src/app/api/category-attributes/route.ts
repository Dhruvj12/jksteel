import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { attributesFor } from "@/server/services/catalog";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json([], { status: 401 });
  const sp = new URL(req.url).searchParams;
  const rows = await attributesFor(sp.get("category"), sp.get("sub"));
  return NextResponse.json(rows.map((r) => ({ id: r.attributeId, code: r.attribute.code, label: r.attribute.label, dataType: r.attribute.dataType, unit: r.attribute.unit, options: r.attribute.options, required: r.isRequired, scope: r.scope, description: r.attribute.description })));
}
