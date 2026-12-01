import { Prisma } from "@prisma/client";
import { db, type Tx } from "@/lib/db";

export type AppSettings = {
  company: { name: string; legalName: string; gstin: string; address: string; phone: string; email: string; stateCode: string };
  dispatch: { requireEwayBill: boolean };
  ewaybill: {
    weightTolerancePct: number; // quantity tolerance between E-Way Bill and dispatch
    thicknessTolMm: number;
    widthTolMm: number;
    requireGstinMatch: boolean;
    blockOnMismatch: boolean; // errors block confirmation
    llmExtraction: boolean; // use configured AI provider if API key present
    ocrEnabled: boolean;
  };
  processing: { lossTolerancePct: number };
  adjustments: { requireApproval: boolean };
  alerts: { agingBucketsDays: number[]; criticalPctOfMin: number };
  documents: { maxSizeMb: number; docTypes: string[] };
};

export const DEFAULT_SETTINGS: AppSettings = {
  company: {
    name: "J K Steel Strips LLP",
    legalName: "J K Steel Strips LLP",
    gstin: "",
    address: "",
    phone: "",
    email: "",
    stateCode: "27",
  },
  dispatch: { requireEwayBill: false },
  ewaybill: { weightTolerancePct: 2, thicknessTolMm: 0.02, widthTolMm: 1, requireGstinMatch: true, blockOnMismatch: true, llmExtraction: true, ocrEnabled: true },
  processing: { lossTolerancePct: 2 },
  adjustments: { requireApproval: true },
  alerts: { agingBucketsDays: [30, 60, 90, 180], criticalPctOfMin: 50 },
  documents: {
    maxSizeMb: 20,
    docTypes: ["EWAY_BILL", "INVOICE", "DELIVERY_CHALLAN", "MTC", "COIL_CERTIFICATE", "PO", "GRN", "LR", "WEIGHBRIDGE", "PHOTO", "OTHER"],
  },
};

const SECTIONS = Object.keys(DEFAULT_SETTINGS) as (keyof AppSettings)[];

export async function getSettings(tx: Tx | typeof db = db): Promise<AppSettings> {
  const rows = await tx.setting.findMany({ where: { key: { in: SECTIONS as string[] } } });
  const out = structuredClone(DEFAULT_SETTINGS);
  for (const r of rows) {
    const k = r.key as keyof AppSettings;
    (out as Record<string, unknown>)[k] = { ...(DEFAULT_SETTINGS[k] as object), ...((r.value as object) ?? {}) };
  }
  return out;
}

export async function saveSettingsSection<K extends keyof AppSettings>(tx: Tx | typeof db, key: K, value: Partial<AppSettings[K]>) {
  const current = (await getSettings(tx))[key];
  const merged = { ...current, ...value } as Prisma.InputJsonValue;
  await tx.setting.upsert({ where: { key }, create: { key, value: merged }, update: { value: merged } });
}
