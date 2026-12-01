import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { storeDocument } from "@/server/storage";
import { friendlyError } from "@/server/errors";

const ENTITY_TYPES = ["COIL", "GRN", "PO", "SO", "DISPATCH", "EWAY_BILL", "PROCESSING", "CUSTOMER", "SUPPLIER", "PRODUCT", "TRANSFER", "RETURN", "ADJUSTMENT"];

// Upload an attachment against a record (multipart: file, docType, entityType, entityId, title).
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthenticated" }, { status: 401 });
  if (!user.permissions.has("documents.upload")) return NextResponse.json({ error: "You do not have permission to upload documents." }, { status: 403 });
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
    const entityType = String(form.get("entityType") ?? "");
    if (entityType && !ENTITY_TYPES.includes(entityType)) return NextResponse.json({ error: "Invalid record type" }, { status: 400 });
    const doc = await storeDocument({
      buffer: Buffer.from(await file.arrayBuffer()),
      fileName: file.name,
      docType: String(form.get("docType") || "OTHER").toUpperCase().replace(/[^A-Z_]/g, "").slice(0, 40) || "OTHER",
      entityType: entityType || undefined,
      entityId: String(form.get("entityId") || "") || undefined,
      title: String(form.get("title") || "") || undefined,
      userId: user.id,
    });
    await db.auditLog.create({ data: { userId: user.id, action: "document.upload", entityType: entityType || "Document", entityId: String(form.get("entityId") || doc.id), summary: `Attached ${doc.fileName} (${doc.docType})` } });
    return NextResponse.json({ id: doc.id });
  } catch (e) {
    return NextResponse.json({ error: friendlyError(e) }, { status: 400 });
  }
}
