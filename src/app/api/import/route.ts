import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { previewImport, commitImport, templateCsv, TEMPLATES, type ImportKind } from "@/server/services/imports";
import { friendlyError } from "@/server/errors";

export const maxDuration = 300;

// GET ?template=KIND → CSV template.  POST (kind, mode=preview|commit, file) → validation report / import.
export async function GET(req: Request) {
  const user = await getCurrentUser();
  if (!user?.permissions.has("admin.import")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const kind = new URL(req.url).searchParams.get("template") as ImportKind;
  if (!TEMPLATES[kind]) return NextResponse.json({ error: "Unknown template" }, { status: 404 });
  return new NextResponse("﻿" + templateCsv(kind), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${kind.toLowerCase()}-template.csv"` } });
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  if (!user.permissions.has("admin.import")) return NextResponse.json({ error: "You do not have permission to import data." }, { status: 403 });
  try {
    const form = await req.formData();
    const kind = String(form.get("kind")) as ImportKind;
    const file = form.get("file");
    if (!TEMPLATES[kind]) return NextResponse.json({ error: "Choose what you are importing." }, { status: 400 });
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file." }, { status: 400 });
    if (file.size > 15 * 1024 * 1024) return NextResponse.json({ error: "The file is larger than 15 MB. Split it into smaller files." }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    if (form.get("mode") === "commit") {
      const message = await commitImport(kind, buf, file.name, user.id);
      revalidatePath("/", "layout");
      return NextResponse.json({ ok: true, message });
    }
    return NextResponse.json({ ok: true, preview: await previewImport(kind, buf, file.name) });
  } catch (e) {
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
