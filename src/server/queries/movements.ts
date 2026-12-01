import { Prisma } from "@prisma/client";
import { listParams, type SP } from "@/components/list";

/** Filters for the stock ledger, shared by the history page and the export. */
export function movementWhere(sp: SP): Prisma.StockMovementWhereInput {
  const p = listParams(sp);
  const ci = (q: string) => ({ contains: q, mode: "insensitive" as const });
  return {
    type: p.get("type") as Prisma.StockMovementWhereInput["type"],
    warehouseId: p.get("warehouse"),
    createdAt: p.get("from") || p.get("to") ? { gte: p.get("from") ? new Date(p.get("from")!) : undefined, lte: p.get("to") ? new Date(`${p.get("to")}T23:59:59`) : undefined } : undefined,
    ...(p.q ? { OR: [{ coil: { coilNo: ci(p.q) } }, { refNo: ci(p.q) }, { documentRef: ci(p.q) }, { notes: ci(p.q) }] } : {}),
  };
}

