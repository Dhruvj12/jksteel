// Inventory ledger core.
//
// RULES (enforced here + by DB constraints):
//  * Every change to a coil's physical weight, reserved weight, status or location goes
//    through `changeCoil`, which writes an immutable StockMovement row in the SAME transaction.
//  * Coils involved in a stock operation are locked with SELECT ... FOR UPDATE (ordered by id
//    to avoid deadlocks) before their balances are read, so concurrent operations serialise.
//  * Available = current − reserved, and only for sellable statuses with quality OK.
import { Prisma, type CoilStatus, type InventoryCoil, type MovementType } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import { AppError } from "../errors";

export const D = (v: Prisma.Decimal.Value | null | undefined) => new Prisma.Decimal(v ?? 0);
export const ZERO = new Prisma.Decimal(0);

export const SELLABLE_STATUSES: CoilStatus[] = ["AVAILABLE", "RESERVED", "PARTIALLY_CONSUMED"];
export const HOLD_STATUSES: CoilStatus[] = ["IN_PROCESSING", "IN_TRANSIT", "QUARANTINED", "QUALITY_HOLD", "DAMAGED", "RETURNED", "ARCHIVED"];
export const TERMINAL_STATUSES: CoilStatus[] = ["DISPATCHED", "CONSUMED"];
/** Statuses that represent physical stock on hand (counted in inventory totals). */
export const ON_HAND_STATUSES: CoilStatus[] = [...SELLABLE_STATUSES, "IN_PROCESSING", "IN_TRANSIT", "QUARANTINED", "QUALITY_HOLD", "DAMAGED", "RETURNED"];

export function isSellable(c: Pick<InventoryCoil, "status" | "qualityStatus">) {
  return SELLABLE_STATUSES.includes(c.status) && c.qualityStatus === "OK";
}

export function availableKg(c: Pick<InventoryCoil, "status" | "qualityStatus" | "currentWeightKg" | "reservedWeightKg">) {
  if (!isSellable(c)) return ZERO;
  const a = D(c.currentWeightKg).minus(D(c.reservedWeightKg));
  return a.isNegative() ? ZERO : a;
}

/** Recomputes the stock status among sellable states; hold/terminal statuses are kept as-is. */
export function settleStatus(c: { status: CoilStatus; currentWeightKg: Prisma.Decimal; originalWeightKg: Prisma.Decimal; reservedWeightKg: Prisma.Decimal }): CoilStatus {
  if (!SELLABLE_STATUSES.includes(c.status)) return c.status;
  if (c.reservedWeightKg.gt(0) && c.reservedWeightKg.gte(c.currentWeightKg)) return "RESERVED";
  if (c.currentWeightKg.lt(c.originalWeightKg)) return "PARTIALLY_CONSUMED";
  return "AVAILABLE";
}

/** Locks the given coils for the rest of the transaction and returns fresh rows. */
export async function lockCoils(tx: Tx, ids: string[]): Promise<Map<string, InventoryCoil>> {
  const unique = [...new Set(ids)].sort();
  if (unique.length === 0) return new Map();
  await tx.$queryRaw(Prisma.sql`SELECT id FROM "InventoryCoil" WHERE id IN (${Prisma.join(unique)}) ORDER BY id FOR UPDATE`);
  const rows = await tx.inventoryCoil.findMany({ where: { id: { in: unique } } });
  if (rows.length !== unique.length) throw new AppError("One or more coils were not found.", "NOT_FOUND");
  return new Map(rows.map((r) => [r.id, r]));
}

export type MovementMeta = {
  type: MovementType;
  refType?: string;
  refId?: string;
  refNo?: string;
  notes?: string;
  documentRef?: string;
  userId?: string | null;
  /** Stock change attributed to the movement's warehouse when it differs from the coil weight change (e.g. transfers). */
  quantityOverride?: Prisma.Decimal.Value;
};

export type CoilChange = {
  weightDelta?: Prisma.Decimal.Value; // signed change to currentWeightKg
  reservedDelta?: Prisma.Decimal.Value; // signed change to reservedWeightKg
  status?: CoilStatus; // explicit status (hold/terminal); otherwise settled automatically
  qualityStatus?: InventoryCoil["qualityStatus"];
  warehouseId?: string;
  locationId?: string | null;
};

/**
 * Applies a change to a LOCKED coil and records the movement. Returns the updated coil.
 * Caller must have obtained `coil` from `lockCoils` in the same transaction.
 */
export async function changeCoil(tx: Tx, coil: InventoryCoil, change: CoilChange, meta: MovementMeta): Promise<InventoryCoil> {
  const before = coil;
  const newCurrent = D(before.currentWeightKg).plus(D(change.weightDelta ?? 0));
  const newReserved = D(before.reservedWeightKg).plus(D(change.reservedDelta ?? 0));
  if (newCurrent.isNegative()) throw new AppError(`Coil ${coil.coilNo}: operation exceeds remaining weight (${before.currentWeightKg} kg).`, "INSUFFICIENT_STOCK");
  if (newReserved.isNegative()) throw new AppError(`Coil ${coil.coilNo}: reserved weight cannot become negative.`, "INVALID_RESERVATION");
  if (newReserved.gt(newCurrent)) throw new AppError(`Coil ${coil.coilNo}: reserved weight would exceed remaining weight.`, "INSUFFICIENT_STOCK");

  let status = change.status ?? before.status;
  if (!change.status) status = settleStatus({ status, currentWeightKg: newCurrent, originalWeightKg: D(before.originalWeightKg), reservedWeightKg: newReserved });

  const updated = await tx.inventoryCoil.update({
    where: { id: coil.id },
    data: {
      currentWeightKg: newCurrent,
      reservedWeightKg: newReserved,
      status,
      qualityStatus: change.qualityStatus,
      warehouseId: change.warehouseId,
      locationId: change.locationId === undefined ? undefined : change.locationId,
      version: { increment: 1 },
    },
  });

  await tx.stockMovement.create({
    data: {
      type: meta.type,
      coilId: coil.id,
      productId: coil.productId,
      warehouseId: updated.warehouseId,
      locationId: updated.locationId,
      quantityKg: meta.quantityOverride !== undefined ? D(meta.quantityOverride) : D(change.weightDelta ?? 0),
      beforeWeightKg: before.currentWeightKg,
      afterWeightKg: newCurrent,
      beforeReservedKg: before.reservedWeightKg,
      afterReservedKg: newReserved,
      beforeStatus: before.status,
      afterStatus: status,
      refType: meta.refType,
      refId: meta.refId,
      refNo: meta.refNo,
      notes: meta.notes,
      documentRef: meta.documentRef,
      userId: meta.userId ?? null,
    },
  });
  return updated;
}

/** Records the creation of a new coil (inward, opening stock, processing output). */
export async function recordCoilCreated(tx: Tx, coil: InventoryCoil, meta: MovementMeta) {
  await tx.stockMovement.create({
    data: {
      type: meta.type,
      coilId: coil.id,
      productId: coil.productId,
      warehouseId: coil.warehouseId,
      locationId: coil.locationId,
      quantityKg: coil.currentWeightKg,
      beforeWeightKg: ZERO,
      afterWeightKg: coil.currentWeightKg,
      beforeReservedKg: ZERO,
      afterReservedKg: ZERO,
      beforeStatus: null,
      afterStatus: coil.status,
      refType: meta.refType,
      refId: meta.refId,
      refNo: meta.refNo,
      notes: meta.notes,
      documentRef: meta.documentRef,
      userId: meta.userId ?? null,
    },
  });
}

/** Initial status for a newly received coil based on its quality status. */
export function statusForQuality(q: InventoryCoil["qualityStatus"]): CoilStatus {
  if (q === "REJECTED") return "QUARANTINED";
  if (q === "HOLD" || q === "PENDING_INSPECTION") return "QUALITY_HOLD";
  return "AVAILABLE";
}

const RETRYABLE = ["P2034", "40001", "40P01", "deadlock detected", "could not serialize"];

/** Runs a stock transaction with retry on deadlock / serialization failures. */
export async function stockTx<T>(fn: (tx: Tx) => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await db.$transaction(fn, { maxWait: 15000, timeout: 30000 });
    } catch (e) {
      lastErr = e;
      const msg = e instanceof Error ? `${(e as { code?: string }).code ?? ""} ${e.message}` : String(e);
      if (!RETRYABLE.some((r) => msg.includes(r)) || i === attempts - 1) throw e;
      await new Promise((r) => setTimeout(r, 50 * (i + 1) + Math.random() * 50));
    }
  }
  throw lastErr;
}

/** Generates a coil number for a warehouse, guaranteeing uniqueness against manual IDs. */
export async function allocateCoilNo(tx: Tx, warehouseCode: string, nextNumber: (tx: Tx, kind: string, vars: Record<string, string>) => Promise<string>) {
  for (let i = 0; i < 20; i++) {
    const no = await nextNumber(tx, "COIL", { WH: warehouseCode });
    const exists = await tx.inventoryCoil.findUnique({ where: { coilNo: no }, select: { id: true } });
    if (!exists) return no;
  }
  throw new AppError("Could not allocate a unique coil ID. Check the numbering scheme.", "NUMBERING");
}
