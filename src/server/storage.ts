// Private document storage on local disk (outside /public). Files are served only through the
// authenticated /api/documents/[id] route. Swap this module for S3/Azure Blob in production if needed.
import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { AppError } from "./errors";
import { getSettings } from "./services/settings";

const ROOT = path.resolve(process.env.STORAGE_DIR || "./storage");

const SIGNATURES: { mime: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { mime: "application/pdf", ext: "pdf", test: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { mime: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { mime: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
  { mime: "text/csv", ext: "csv", test: () => false },
];

/** Detects file type from content (never trusts the client-provided name/MIME). */
export function sniffType(buf: Buffer): { mime: string; ext: string } | null {
  for (const s of SIGNATURES) if (s.test(buf)) return { mime: s.mime, ext: s.ext };
  // Office / spreadsheets (zip container)
  if (buf[0] === 0x50 && buf[1] === 0x4b) return { mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx" };
  return null;
}

export function sha256(buf: Buffer) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

export async function storeDocument(opts: {
  buffer: Buffer;
  fileName: string;
  docType: string;
  entityType?: string;
  entityId?: string;
  title?: string;
  userId?: string;
  allow?: string[]; // allowed MIME types
}) {
  const settings = await getSettings();
  const max = settings.documents.maxSizeMb * 1024 * 1024;
  if (opts.buffer.length === 0) throw new AppError("The file is empty.", "VALIDATION");
  if (opts.buffer.length > max) throw new AppError(`File exceeds the ${settings.documents.maxSizeMb} MB limit.`, "VALIDATION");
  const type = sniffType(opts.buffer);
  const allow = opts.allow ?? ["application/pdf", "image/png", "image/jpeg", "image/webp"];
  if (!type || !allow.includes(type.mime)) throw new AppError("Unsupported file type. Upload a PDF or an image (PNG, JPG, WEBP).", "VALIDATION");
  const hash = sha256(opts.buffer);
  const now = new Date();
  const key = path.posix.join(String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"), `${crypto.randomUUID()}.${type.ext}`);
  const full = path.join(ROOT, key);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, opts.buffer, { flag: "wx" });
  const safeName = opts.fileName.replace(/[^\w.\- ()]/g, "_").slice(0, 180) || `document.${type.ext}`;
  return db.document.create({
    data: {
      fileName: safeName,
      mimeType: type.mime,
      sizeBytes: opts.buffer.length,
      sha256: hash,
      storageKey: key,
      docType: opts.docType,
      entityType: opts.entityType,
      entityId: opts.entityId,
      title: opts.title,
      uploadedById: opts.userId,
    },
  });
}

export async function readDocument(storageKey: string): Promise<Buffer> {
  const full = path.resolve(ROOT, storageKey);
  if (!full.startsWith(ROOT + path.sep)) throw new AppError("Invalid document path.", "FORBIDDEN");
  return fs.readFile(full);
}
