import type { Tx } from "@/lib/db";
import { Prisma } from "@prisma/client";

export type NumberingScheme = { prefix: string; padding: number; yearly?: boolean };

/** Defaults; overridable in Admin → System Settings → Numbering (Setting key "numbering"). */
export const DEFAULT_NUMBERING: Record<string, NumberingScheme> = {
  COIL: { prefix: "JK-{WH}-", padding: 6 },
  GRN: { prefix: "GRN-", padding: 5, yearly: true },
  PO: { prefix: "PO-", padding: 5, yearly: true },
  SO: { prefix: "SO-", padding: 5, yearly: true },
  DISPATCH: { prefix: "DSP-", padding: 5, yearly: true },
  PROCESSING: { prefix: "PJ-", padding: 5, yearly: true },
  TRANSFER: { prefix: "TRF-", padding: 5, yearly: true },
  ADJUSTMENT: { prefix: "ADJ-", padding: 5, yearly: true },
  RETURN: { prefix: "RET-", padding: 5, yearly: true },
  CUSTOMER: { prefix: "CUS-", padding: 4 },
  SUPPLIER: { prefix: "SUP-", padding: 4 },
  MILL: { prefix: "MIL-", padding: 3 },
  PRODUCT: { prefix: "JKP-", padding: 5 },
};

/** Indian financial year label, e.g. "2627" for Apr 2026 to Mar 2027. */
export function fiscalYear(d = new Date()): string {
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return `${String(y).slice(2)}${String(y + 1).slice(2)}`;
}

export async function getNumberingSchemes(tx: Tx): Promise<Record<string, NumberingScheme>> {
  const s = await tx.setting.findUnique({ where: { key: "numbering" } });
  const custom = (s?.value ?? {}) as Record<string, Partial<NumberingScheme>>;
  const out: Record<string, NumberingScheme> = {};
  for (const [k, v] of Object.entries(DEFAULT_NUMBERING)) out[k] = { ...v, ...(custom[k] ?? {}) };
  return out;
}

/** Atomically allocates the next number for a document kind. Safe under concurrency. */
export async function nextNumber(tx: Tx, kind: string, vars: Record<string, string> = {}): Promise<string> {
  const scheme = (await getNumberingSchemes(tx))[kind];
  if (!scheme) throw new Error(`Unknown numbering kind ${kind}`);
  let prefix = scheme.prefix;
  for (const [k, v] of Object.entries(vars)) prefix = prefix.split(`{${k}}`).join(v);
  const fy = scheme.yearly ? `${fiscalYear()}-` : "";
  const seqKey = `${kind}:${prefix}${fy}`;
  const rows = await tx.$queryRaw<{ n: number }[]>(Prisma.sql`
    INSERT INTO "NumberSequence" ("key", "next", "updatedAt") VALUES (${seqKey}, 2, now())
    ON CONFLICT ("key") DO UPDATE SET "next" = "NumberSequence"."next" + 1, "updatedAt" = now()
    RETURNING "next" - 1 AS n`);
  const n = Number(rows[0].n);
  return `${prefix}${fy}${String(n).padStart(scheme.padding, "0")}`;
}
