import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { uploadEwayBill } from "@/server/ewaybill/service";
import { friendlyError } from "@/server/errors";

export const maxDuration = 120;

// Upload one E-Way Bill document (PDF or image). It is read, checked and, where unambiguous, matched to a dispatch.
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Your session has expired. Sign in again." }, { status: 401 });
  if (!user.permissions.has("ewaybill.upload")) return NextResponse.json({ error: "You do not have permission to upload E-Way Bills." }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "Choose a file to upload." }, { status: 400 });
    const dispatchId = String(form.get("dispatchId") || "") || undefined;
    const id = await uploadEwayBill({ buffer: Buffer.from(await file.arrayBuffer()), name: file.name }, user.id, dispatchId ? { dispatchId } : undefined);
    revalidatePath("/operations", "layout");
    return NextResponse.json({ id });
  } catch (e) {
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
