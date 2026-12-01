"use server";

import { run } from "@/server/action";
import { updateCoilDetails, moveCoilLocation, setCoilQuality, requestAdjustment, decideAdjustment } from "@/server/services/stock-ops";
import { reserveStock, releaseReservation, modifyReservation } from "@/server/services/sales";
import type { QualityStatus } from "@prisma/client";

export async function updateCoilAction(coilId: string, data: unknown) {
  return run("inventory.edit", (u) => updateCoilDetails(coilId, data, u.id), { message: "Coil details updated" });
}

export async function moveCoilAction(coilId: string, locationId: string | null) {
  return run("inventory.edit", (u) => moveCoilLocation(coilId, locationId, u.id), { message: "Location updated" });
}

export async function setQualityAction(coilId: string, quality: QualityStatus, note: string) {
  return run("inventory.edit", (u) => setCoilQuality(coilId, quality, note || "Updated", u.id), { message: "Quality status updated" });
}

export async function requestAdjustmentAction(data: unknown) {
  return run("adjustments.create", async (u) => {
    const a = await requestAdjustment(data, u.id, u.permissions.has("adjustments.approve"));
    return { id: a.id, adjustmentNo: a.adjustmentNo };
  }, { message: "Adjustment submitted" });
}

export async function decideAdjustmentAction(id: string, decision: "APPROVED" | "REJECTED", note?: string) {
  return run("adjustments.approve", (u) => decideAdjustment(id, decision, u.id, note), { message: decision === "APPROVED" ? "Adjustment approved and applied" : "Adjustment rejected" });
}

export async function reserveAction(data: unknown) {
  return run("reservations.manage", (u) => reserveStock(data, u.id), { message: "Stock reserved" });
}

export async function releaseReservationAction(id: string, reason?: string) {
  return run("reservations.manage", (u) => releaseReservation(id, u.id, reason || "Released by user"), { message: "Reservation released" });
}

export async function modifyReservationAction(id: string, weightKg: number) {
  return run("reservations.manage", (u) => modifyReservation(id, weightKg, u.id), { message: "Reservation updated" });
}
