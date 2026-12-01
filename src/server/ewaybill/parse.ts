// Heuristic E-Way Bill text parser.
//
// Works on text extracted from NIC/GST portal E-Way Bill PDFs (ewaybillgst.gov.in) and
// similar layouts. Layouts vary, so every field carries a confidence score and nothing is
// assumed: missing fields stay null and are flagged for manual entry.

export type ExtractedItem = {
  hsnCode: string | null;
  description: string | null;
  quantity: number | null;
  unit: string | null;
  taxableValue: number | null;
  taxRate: string | null;
};

export type ExtractedEwb = {
  ewbNo: string | null;
  ewbDate: string | null; // ISO
  validUntil: string | null; // ISO
  fromGstin: string | null;
  fromName: string | null;
  toGstin: string | null;
  toName: string | null;
  invoiceNo: string | null;
  invoiceDate: string | null; // ISO
  challanNo: string | null;
  transporterName: string | null;
  transporterId: string | null;
  vehicleNo: string | null;
  totalValue: number | null;
  totalQuantity: number | null;
  quantityUnit: string | null;
  items: ExtractedItem[];
};

export type FieldConfidence = Partial<Record<keyof Omit<ExtractedEwb, "items">, number>>;

export const EMPTY_EWB: ExtractedEwb = {
  ewbNo: null, ewbDate: null, validUntil: null, fromGstin: null, fromName: null, toGstin: null, toName: null,
  invoiceNo: null, invoiceDate: null, challanNo: null, transporterName: null, transporterId: null, vehicleNo: null,
  totalValue: null, totalQuantity: null, quantityUnit: null, items: [],
};

export const GSTIN_RE = /\b(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/g;
const VEHICLE_RE = /\b([A-Z]{2}[ -]?\d{1,2}[ -]?[A-Z]{0,3}[ -]?\d{4})\b/;

export function isValidGstin(g: string | null | undefined): boolean {
  if (!g) return false;
  const s = g.trim().toUpperCase();
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(s)) return false;
  // GSTIN checksum (mod 36)
  const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const v = chars.indexOf(s[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(v / 36) + (v % 36);
  }
  const check = chars[(36 - (sum % 36)) % 36];
  return check === s[14];
}

export function normVehicle(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return s || null;
}

export function normDocNo(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.toUpperCase().replace(/[\s]/g, "").replace(/^0+(?=\d)/, "");
  return s || null;
}

/** Parses dd/mm/yyyy [hh:mm[:ss] [AM|PM]] or dd-mm-yyyy or dd-Mon-yyyy into ISO (IST assumed). */
export function parseIndianDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const months: Record<string, number> = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
  const m = s.match(/(\d{1,2})[\/\-. ]([A-Za-z]{3}|\d{1,2})[\/\-. ](\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?/i);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = /\d/.test(m[2]) ? Number(m[2]) : months[m[2].toUpperCase()];
  let y = Number(m[3]);
  if (y < 100) y += 2000;
  let hh = m[4] ? Number(m[4]) : 0;
  const mm = m[5] ? Number(m[5]) : 0;
  const ss = m[6] ? Number(m[6]) : 0;
  if (m[7]) {
    const pm = m[7].toUpperCase() === "PM";
    if (pm && hh < 12) hh += 12;
    if (!pm && hh === 12) hh = 0;
  }
  if (!mo || mo > 12 || d > 31) return null;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}+05:30`;
  const t = new Date(iso);
  return isNaN(t.getTime()) ? null : t.toISOString();
}

function num(s: string | undefined | null): number | null {
  if (!s) return null;
  const n = Number(s.replace(/,/g, ""));
  return isFinite(n) ? n : null;
}

function after(text: string, labels: RegExp, valueRe: RegExp, window = 120): string | null {
  const m = labels.exec(text);
  if (!m) return null;
  const seg = text.slice(m.index + m[0].length, m.index + m[0].length + window);
  const v = valueRe.exec(seg);
  return v ? (v[1] ?? v[0]).trim() : null;
}

const UNIT_MAP: Record<string, string> = {
  KGS: "KGS", KG: "KGS", KILOGRAMS: "KGS", KILOGRAM: "KGS",
  MTS: "MTS", MT: "MTS", TON: "MTS", TONS: "MTS", TONNES: "MTS", TONNE: "MTS", "METRIC TON": "MTS",
  NOS: "NOS", PCS: "NOS", NUMBERS: "NOS", MTR: "MTR", METERS: "MTR", QTL: "QTL", QUINTAL: "QTL",
};

export function unitToKgFactor(u: string | null | undefined): number | null {
  if (!u) return null;
  const k = UNIT_MAP[u.toUpperCase().trim()] ?? u.toUpperCase().trim();
  if (k === "KGS") return 1;
  if (k === "MTS") return 1000;
  if (k === "QTL") return 100;
  return null;
}

/** Extract fields from raw text. Returns data + per-field confidence (0..1). */
export function parseEwayBillText(raw: string): { data: ExtractedEwb; confidence: FieldConfidence } {
  const text = raw.replace(/\r/g, "").replace(/[ \t]+/g, " ");
  const flat = text.replace(/\n/g, " ");
  const upper = flat.toUpperCase();
  const data: ExtractedEwb = structuredClone(EMPTY_EWB);
  const conf: FieldConfidence = {};

  // E-Way Bill number: 12 digits, often printed as "1234 5678 9012"
  const ewbLabeled = after(upper, /E[\s-]*WAY\s*BILL\s*(?:NO\.?|NUMBER)\s*[:\-]?/, /(\d{4}\s?\d{4}\s?\d{4})/, 40);
  if (ewbLabeled) {
    data.ewbNo = ewbLabeled.replace(/\s/g, "");
    conf.ewbNo = 0.95;
  } else {
    const any = upper.match(/\b(\d{4}\s\d{4}\s\d{4}|\d{12})\b/);
    if (any) { data.ewbNo = any[1].replace(/\s/g, ""); conf.ewbNo = 0.5; }
  }

  const dateRe = /(\d{1,2}[\/\-.](?:\d{1,2}|[A-Za-z]{3})[\/\-.]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:AM|PM)?)?)/i;
  const ewbDate = after(upper, /(?:E[\s-]*WAY\s*BILL\s*DATE|GENERATED\s*DATE|GEN(?:ERATED)?\.?\s*ON)\s*[:\-]?/, dateRe, 60);
  if (ewbDate) { data.ewbDate = parseIndianDate(ewbDate); conf.ewbDate = data.ewbDate ? 0.9 : 0.3; }
  const valid = after(upper, /VALID\s*(?:UP\s*TO|UPTO|UNTIL|TILL)\s*[:\-]?/, dateRe, 60);
  if (valid) { data.validUntil = parseIndianDate(valid); conf.validUntil = data.validUntil ? 0.9 : 0.3; }

  // GSTINs: prefer labeled "GSTIN of Supplier/Consignor" / "GSTIN of Recipient/Consignee"
  const gFrom = after(upper, /(?:GSTIN\s*OF\s*(?:SUPPLIER|CONSIGNOR)|FROM\s*GSTIN|SUPPLIER\s*GSTIN|GENERATED\s*BY)\s*[:\-]?/, /(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])/, 80);
  const gTo = after(upper, /(?:GSTIN\s*OF\s*(?:RECIPIENT|CONSIGNEE|RECEIVER)|TO\s*GSTIN|RECIPIENT\s*GSTIN)\s*[:\-]?/, /(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z])/, 80);
  const allG = [...new Set([...upper.matchAll(GSTIN_RE)].map((m) => m[1]))];
  if (gFrom) { data.fromGstin = gFrom; conf.fromGstin = isValidGstin(gFrom) ? 0.95 : 0.6; }
  if (gTo) { data.toGstin = gTo; conf.toGstin = isValidGstin(gTo) ? 0.95 : 0.6; }
  if (!data.fromGstin && allG[0]) { data.fromGstin = allG[0]; conf.fromGstin = 0.4; }
  if (!data.toGstin) {
    const other = allG.find((g) => g !== data.fromGstin);
    if (other) { data.toGstin = other; conf.toGstin = 0.4; }
  }

  // Names often follow GSTIN lines: "GSTIN of Supplier 27XXXX..., ABC STEEL LLP"
  const nameAfter = (g: string | null) => {
    if (!g) return null;
    const i = upper.indexOf(g);
    if (i < 0) return null;
    const seg = flat.slice(i + g.length, i + g.length + 90).replace(/^[\s,:\-]+/, "");
    const m = seg.match(/^([A-Za-z0-9&.,()'\- ]{3,70}?)(?=\s{2,}|\s*(?:PLACE|DISPATCH|GSTIN|DELIVERY|ADDRESS|STATE|DOCUMENT|\d{6})|$)/i);
    return m ? m[1].trim().replace(/[,.\s]+$/, "") : null;
  };
  data.fromName = nameAfter(data.fromGstin);
  if (data.fromName) conf.fromName = 0.5;
  data.toName = nameAfter(data.toGstin);
  if (data.toName) conf.toName = 0.5;

  // Document details: "Tax Invoice - INV/123/26-27 - 01/12/2026" or "Document No. : X"
  const docLine = upper.match(/(TAX\s*INVOICE|BILL\s*OF\s*SUPPLY|DELIVERY\s*CHALLAN|INVOICE)\s*[-:]\s*([A-Z0-9\/\-]{2,30})\s*[-:]\s*(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4})/);
  if (docLine) {
    const isChallan = docLine[1].includes("CHALLAN");
    if (isChallan) { data.challanNo = docLine[2]; conf.challanNo = 0.85; }
    else { data.invoiceNo = docLine[2]; conf.invoiceNo = 0.85; data.invoiceDate = parseIndianDate(docLine[3]); if (data.invoiceDate) conf.invoiceDate = 0.85; }
  }
  if (!data.invoiceNo) {
    const inv = after(upper, /(?:INVOICE\s*(?:NO\.?|NUMBER)|DOC(?:UMENT)?\.?\s*NO\.?)\s*[:\-]?/, /([A-Z0-9][A-Z0-9\/\-]{1,30})/, 40);
    if (inv) { data.invoiceNo = inv; conf.invoiceNo = 0.6; }
  }
  if (!data.invoiceDate) {
    const invd = after(upper, /(?:INVOICE\s*DATE|DOC(?:UMENT)?\.?\s*DATE)\s*[:\-]?/, dateRe, 40);
    if (invd) { data.invoiceDate = parseIndianDate(invd); if (data.invoiceDate) conf.invoiceDate = 0.7; }
  }
  if (!data.challanNo) {
    const ch = after(upper, /(?:DELIVERY\s*CHALLAN|CHALLAN)\s*(?:NO\.?)?\s*[:\-]?/, /([A-Z0-9][A-Z0-9\/\-]{1,30})/, 40);
    if (ch && ch !== data.invoiceNo) { data.challanNo = ch; conf.challanNo = 0.5; }
  }

  // Transporter
  const tId = after(upper, /TRANSPORTER\s*(?:ID|GSTIN)\s*[:\-]?/, /(\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]|[A-Z0-9]{15})/, 60);
  if (tId) { data.transporterId = tId; conf.transporterId = 0.8; }
  const tName = after(flat, /TRANSPORTER\s*NAME\s*[:\-]?/i, /([A-Za-z0-9&.,()'\- ]{3,60}?)(?=\s{2,}|\s+(?:TRANSPORTER|VEHICLE|MODE|PART|DOC)|$)/i, 80);
  if (tName) { data.transporterName = tName.trim(); conf.transporterName = 0.6; }

  // Vehicle
  const vLabeled = after(upper, /VEHICLE\s*(?:NO\.?|NUMBER)?\s*[:\-]?/, VEHICLE_RE, 50);
  if (vLabeled) { data.vehicleNo = normVehicle(vLabeled); conf.vehicleNo = 0.9; }
  else {
    const v = upper.match(VEHICLE_RE);
    if (v) { data.vehicleNo = normVehicle(v[1]); conf.vehicleNo = 0.4; }
  }

  // Values
  const tv = after(upper, /(?:TOTAL\s*INV(?:OICE)?\.?\s*(?:AMT|AMOUNT|VALUE)|TOTAL\s*VALUE|VALUE\s*OF\s*GOODS)\s*[:\-]?\s*(?:RS\.?|INR|₹)?/, /([\d,]+(?:\.\d{1,2})?)/, 40);
  if (tv) { data.totalValue = num(tv); conf.totalValue = data.totalValue ? 0.75 : 0; }

  // Item lines: HSN (4-8 digits starting 72/73 for steel, but accept any) + qty + unit
  const itemRe = /\b((?:72|73|74|75|76|78|79|80|81)\d{2,6})\b\s*[-–]?\s*([A-Za-z][A-Za-z0-9 .,&\/()x×*\-]{2,80}?)\s+([\d,]+(?:\.\d+)?)\s*(KGS|KG|MTS|MT|TONNES?|TONS?|NOS|PCS|QTL)\b\s*(?:([\d,]+(?:\.\d{1,2})?))?/gi;
  for (const m of flat.matchAll(itemRe)) {
    const hsn = m[1];
    data.items.push({
      hsnCode: hsn,
      description: m[2].trim(),
      quantity: num(m[3]),
      unit: UNIT_MAP[m[4].toUpperCase()] ?? m[4].toUpperCase(),
      taxableValue: num(m[5]),
      taxRate: null,
    });
  }
  // Fallback: HSN code + separate quantity
  if (data.items.length === 0) {
    const hsn = after(upper, /HSN\s*(?:CODE)?\s*[:\-]?/, /(\d{4,8})/, 30);
    const qty = upper.match(/([\d,]+(?:\.\d+)?)\s*(KGS|KG|MTS|MT|TONNES?|TONS?)\b/);
    if (hsn || qty) {
      data.items.push({ hsnCode: hsn, description: null, quantity: qty ? num(qty[1]) : null, unit: qty ? UNIT_MAP[qty[2]] ?? qty[2] : null, taxableValue: null, taxRate: null });
    }
  }
  if (data.items.length) {
    const units = new Set(data.items.map((i) => i.unit).filter(Boolean));
    if (units.size === 1) {
      data.quantityUnit = [...units][0] ?? null;
      data.totalQuantity = data.items.reduce((s, i) => s + (i.quantity ?? 0), 0) || null;
      conf.totalQuantity = 0.6;
    } else {
      // convert to KGS where possible
      let kg = 0, ok = true;
      for (const i of data.items) { const f = unitToKgFactor(i.unit); if (f === null || i.quantity === null) ok = false; else kg += i.quantity * f; }
      if (ok) { data.totalQuantity = kg; data.quantityUnit = "KGS"; conf.totalQuantity = 0.5; }
    }
  }
  return { data, confidence: conf };
}

/** Pulls steel spec hints out of a free-text description, e.g. "CRCA 0.80 X 1250 MM IS513". */
export function specFromDescription(desc: string | null | undefined): { thicknessMm?: number; widthMm?: number; grade?: string } {
  if (!desc) return {};
  const out: { thicknessMm?: number; widthMm?: number; grade?: string } = {};
  const dims = desc.match(/(\d{1,2}(?:\.\d{1,3})?)\s*(?:MM)?\s*[X×*]\s*(\d{2,4}(?:\.\d{1,2})?)/i);
  if (dims) {
    const t = Number(dims[1]);
    const w = Number(dims[2]);
    if (t > 0 && t < 30) out.thicknessMm = t;
    if (w >= 3 && w <= 2500) out.widthMm = w;
  }
  const g = desc.match(/\b(DX5\dD|DC0\d|SPC[CDE]|SGCC|SGHC|S\d{3}(?:GD|MC)?|IS\s?513\s?(?:CR\d|O|D|DD|EDD)?|IS\s?277|DD|EDD|IF|CRCA|AZ\d{2,3}|Z\d{2,3}|SS\s?\d{3}L?|\d{3}L?)\b/i);
  if (g) out.grade = g[1].toUpperCase().replace(/\s+/g, " ");
  return out;
}
