// E-Way Bill extraction pipeline (resilient, honest about uncertainty).
//
//   1. Digital PDF  -> embedded text (unpdf / pdf.js)       -> heuristic parser
//      Scanned PDF  -> pages rendered + local OCR           -> heuristic parser
//   2. Image        -> local OCR (tesseract.js)             -> heuristic parser
//   3. Optional AI  -> Claude reads the PDF/image directly  (needs ANTHROPIC_API_KEY)
//      When both run, values are cross-checked: agreement raises confidence,
//      disagreement lowers it and is flagged for review.
//   If nothing readable is found the bill is marked EXTRACTION_FAILED and the
//   user enters the fields manually from the preview.
import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { EMPTY_EWB, parseEwayBillText, parseIndianDate, normVehicle, normDocNo, type ExtractedEwb, type FieldConfidence } from "./parse";

export type ExtractionResult = {
  data: ExtractedEwb;
  confidence: FieldConfidence;
  method: string; // "pdf-text" | "ocr" | "ai" | "pdf-text+ai" | "none"
  rawText: string;
  notes: string[];
  failed: boolean;
};

async function pdfText(buf: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(doc, { mergePages: true });
  return text ?? "";
}

/** Renders the first pages of a (scanned) PDF to PNG so they can be OCR'd locally. */
async function pdfPagesAsImages(buf: Buffer, maxPages = 2): Promise<Buffer[]> {
  const { renderPageAsImage, getDocumentProxy } = await import("unpdf");
  const doc = await getDocumentProxy(new Uint8Array(buf));
  const out: Buffer[] = [];
  for (let p = 1; p <= Math.min(doc.numPages, maxPages); p++) {
    const img = await renderPageAsImage(new Uint8Array(buf), p, { canvasImport: () => import("@napi-rs/canvas"), scale: 2 });
    out.push(Buffer.from(img));
  }
  return out;
}

async function ocrImage(buf: Buffer): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error("OCR timed out")), 90_000));
    const r = await Promise.race([worker.recognize(buf), timeout]);
    return r.data.text ?? "";
  } finally {
    await worker.terminate().catch(() => {});
  }
}

const AI_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["ewbNo", "ewbDate", "validUntil", "fromGstin", "fromName", "toGstin", "toName", "invoiceNo", "invoiceDate", "challanNo", "transporterName", "transporterId", "vehicleNo", "totalValue", "items", "uncertainFields"],
  properties: {
    ewbNo: { type: ["string", "null"], description: "12-digit E-Way Bill number, digits only" },
    ewbDate: { type: ["string", "null"], description: "Generated date-time as printed (dd/mm/yyyy hh:mm AM/PM)" },
    validUntil: { type: ["string", "null"], description: "Valid upto date-time as printed" },
    fromGstin: { type: ["string", "null"] },
    fromName: { type: ["string", "null"] },
    toGstin: { type: ["string", "null"] },
    toName: { type: ["string", "null"] },
    invoiceNo: { type: ["string", "null"], description: "Document number when the document type is a tax invoice / bill of supply" },
    invoiceDate: { type: ["string", "null"] },
    challanNo: { type: ["string", "null"], description: "Delivery challan number if the document type is a challan" },
    transporterName: { type: ["string", "null"] },
    transporterId: { type: ["string", "null"] },
    vehicleNo: { type: ["string", "null"] },
    totalValue: { type: ["number", "null"], description: "Total invoice value in INR" },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["hsnCode", "description", "quantity", "unit", "taxableValue", "taxRate"],
        properties: {
          hsnCode: { type: ["string", "null"] },
          description: { type: ["string", "null"] },
          quantity: { type: ["number", "null"] },
          unit: { type: ["string", "null"], description: "UQC as printed, e.g. KGS, MTS, NOS" },
          taxableValue: { type: ["number", "null"] },
          taxRate: { type: ["string", "null"] },
        },
      },
    },
    uncertainFields: { type: "array", items: { type: "string" }, description: "Names of fields that were unreadable, ambiguous or guessed" },
  },
} as const;

type AiOut = {
  ewbNo: string | null; ewbDate: string | null; validUntil: string | null; fromGstin: string | null; fromName: string | null;
  toGstin: string | null; toName: string | null; invoiceNo: string | null; invoiceDate: string | null; challanNo: string | null;
  transporterName: string | null; transporterId: string | null; vehicleNo: string | null; totalValue: number | null;
  items: ExtractedEwb["items"]; uncertainFields: string[];
};

export function aiExtractionAvailable(): boolean {
  return !!process.env.ANTHROPIC_API_KEY?.trim();
}

async function aiExtract(buf: Buffer, mime: string): Promise<AiOut> {
  const client = new Anthropic({ timeout: 120_000, maxRetries: 2 });
  const b64 = buf.toString("base64");
  const docBlock: Anthropic.Beta.BetaContentBlockParam =
    mime === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } }
      : { type: "image", source: { type: "base64", media_type: mime as "image/png" | "image/jpeg" | "image/webp", data: b64 } };
  const response = await client.beta.messages.create({
    model: "claude-opus-5-5",
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema: AI_SCHEMA as unknown as Record<string, unknown> } },
    system:
      "You extract fields from Indian GST E-Way Bill documents for a steel company's dispatch verification. " +
      "Copy values exactly as printed. Never invent or infer a value that is not visible: use null instead and list the field in uncertainFields. " +
      "Quantities must be numbers in the printed unit; do not convert units.",
    messages: [{ role: "user", content: [docBlock, { type: "text", text: "Extract the E-Way Bill fields and every goods line." }] }],
  });
  if (response.stop_reason === "refusal") throw new Error("AI extraction declined to process this document.");
  if (response.stop_reason === "max_tokens") throw new Error("AI extraction output was truncated.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  return JSON.parse(text) as AiOut;
}

function fromAi(ai: AiOut): { data: ExtractedEwb; confidence: FieldConfidence } {
  const data: ExtractedEwb = {
    ...EMPTY_EWB,
    ewbNo: ai.ewbNo?.replace(/\D/g, "") || null,
    ewbDate: parseIndianDate(ai.ewbDate) ?? null,
    validUntil: parseIndianDate(ai.validUntil) ?? null,
    fromGstin: ai.fromGstin?.toUpperCase().replace(/\s/g, "") || null,
    fromName: ai.fromName,
    toGstin: ai.toGstin?.toUpperCase().replace(/\s/g, "") || null,
    toName: ai.toName,
    invoiceNo: ai.invoiceNo,
    invoiceDate: parseIndianDate(ai.invoiceDate) ?? null,
    challanNo: ai.challanNo,
    transporterName: ai.transporterName,
    transporterId: ai.transporterId,
    vehicleNo: normVehicle(ai.vehicleNo),
    totalValue: ai.totalValue,
    items: ai.items ?? [],
    totalQuantity: null,
    quantityUnit: null,
  };
  const units = new Set(data.items.map((i) => i.unit?.toUpperCase()).filter(Boolean));
  if (data.items.length && units.size === 1) {
    data.quantityUnit = [...units][0] as string;
    data.totalQuantity = data.items.reduce((s, i) => s + (i.quantity ?? 0), 0);
  }
  const confidence: FieldConfidence = {};
  for (const k of Object.keys(EMPTY_EWB) as (keyof FieldConfidence)[]) {
    if (k === ("items" as never)) continue;
    const v = (data as Record<string, unknown>)[k];
    if (v !== null && v !== undefined) confidence[k] = ai.uncertainFields?.includes(k) ? 0.5 : 0.85;
  }
  return { data, confidence };
}

const CMP: (keyof FieldConfidence)[] = ["ewbNo", "fromGstin", "toGstin", "invoiceNo", "vehicleNo", "challanNo"];

/** Merge AI + text results: prefer agreement, flag disagreement. */
function merge(a: { data: ExtractedEwb; confidence: FieldConfidence }, t: { data: ExtractedEwb; confidence: FieldConfidence }, notes: string[]) {
  const data = { ...a.data };
  const conf: FieldConfidence = { ...a.confidence };
  for (const k of Object.keys(EMPTY_EWB) as (keyof ExtractedEwb)[]) {
    if (k === "items") continue;
    const av = a.data[k] as unknown;
    const tv = t.data[k] as unknown;
    const kk = k as keyof FieldConfidence;
    if ((av === null || av === undefined) && tv !== null && tv !== undefined) {
      (data as Record<string, unknown>)[k] = tv;
      conf[kk] = t.confidence[kk] ?? 0.4;
    } else if (av !== null && tv !== null && CMP.includes(kk)) {
      const same = normDocNo(String(av)) === normDocNo(String(tv));
      conf[kk] = same ? 0.99 : Math.min(conf[kk] ?? 0.6, 0.45);
      if (!same) notes.push(`${k}: document text reads "${tv}" but AI read "${av}". Please verify.`);
    }
  }
  if (!data.items.length && t.data.items.length) data.items = t.data.items;
  return { data, confidence: conf };
}

export async function extractEwayBill(buf: Buffer, mime: string, opts: { ai: boolean; ocr: boolean }): Promise<ExtractionResult> {
  const notes: string[] = [];
  let rawText = "";
  let textResult: { data: ExtractedEwb; confidence: FieldConfidence } | null = null;
  let method = "none";

  try {
    if (mime === "application/pdf") {
      rawText = await pdfText(buf);
      if (rawText.replace(/\s/g, "").length >= 80) {
        textResult = parseEwayBillText(rawText);
        method = "pdf-text";
      } else if (opts.ocr) {
        notes.push("This PDF has no text layer (scanned). Read with local OCR. Check every value carefully.");
        const pages = await pdfPagesAsImages(buf);
        for (const img of pages) rawText += `
${await ocrImage(img)}`;
        if (rawText.trim().length > 40) {
          textResult = parseEwayBillText(rawText);
          method = "ocr";
          for (const k of Object.keys(textResult.confidence) as (keyof FieldConfidence)[]) textResult.confidence[k] = Math.min(0.7, (textResult.confidence[k] ?? 0) * 0.8);
        }
      } else {
        notes.push("This PDF has no readable text layer (likely a scan) and OCR is disabled.");
      }
    } else if (mime.startsWith("image/") && opts.ocr) {
      rawText = await ocrImage(buf);
      if (rawText.trim().length > 40) {
        textResult = parseEwayBillText(rawText);
        method = "ocr";
        notes.push("Read with OCR. Check every value carefully.");
        for (const k of Object.keys(textResult.confidence) as (keyof FieldConfidence)[]) textResult.confidence[k] = Math.min(0.7, (textResult.confidence[k] ?? 0) * 0.8);
      }
    }
  } catch (e) {
    notes.push(`Local text extraction failed: ${e instanceof Error ? e.message : String(e)}`);
  }

  let result = textResult;
  if (opts.ai && aiExtractionAvailable()) {
    try {
      const ai = fromAi(await aiExtract(buf, mime));
      result = textResult ? merge(ai, textResult, notes) : ai;
      method = textResult ? `${method}+ai` : "ai";
    } catch (e) {
      notes.push(`AI extraction unavailable: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else if (!textResult) {
    notes.push("Set ANTHROPIC_API_KEY to enable AI reading of scanned documents, or enter the fields manually.");
  }

  if (!result) return { data: structuredClone(EMPTY_EWB), confidence: {}, method: "none", rawText, notes, failed: true };
  const keyFields = ["ewbNo", "toGstin", "invoiceNo"] as const;
  const missing = keyFields.filter((k) => !result!.data[k]);
  if (missing.length) notes.push(`Not found in document: ${missing.join(", ")}.`);
  return { ...result, method, rawText, notes, failed: !result.data.ewbNo && !result.data.toGstin && !result.data.invoiceNo };
}
