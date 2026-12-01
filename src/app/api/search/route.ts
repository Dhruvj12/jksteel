import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { globalSearch } from "@/server/services/search";

export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q") ?? "";
  return NextResponse.json(await globalSearch(q.slice(0, 100), user));
}
