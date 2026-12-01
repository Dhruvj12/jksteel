import { z } from "zod";
import { Prisma, type InventoryCoil } from "@prisma/client";
import { db, type Tx } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { availableKg, changeCoil, D, isSellable, lockCoils, recordCoilCreated, settleStatus, stockTx, ZERO } from "./inventory-core";
import { getSettings } from "./settings";

const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());
const optDec = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().optional());

export const jobSchema = z.object({
  processType: z.enum(["SLITTING", "CUT_TO_LENGTH", "TRIMMING", "OTHER"]),
  warehouseId: z.string().min(1, "Warehouse is required"),
  machine: optStr,
  operator: optStr,
  plannedDate: z.preprocess((v) => (v === "" ? undefined : v), z.coerce.date().optional()),
  salesOrderId: optStr,
  remarks: optStr,
  plan: z.array(z.object({ widthMm: optDec, lengthMm: optDec, count: z.coerce.number().int().positive().optional(), note: optStr })).optional(),
  inputs: z.array(z.object({ coilId: z.string().min(1), plannedWeightKg: z.coerce.number().positive() })).min(1, "Select at least one parent coil"),
});

export async function createProcessingJob(input: unknown, userId: string) {
  const d = jobSchema.parse(input);
  return stockTx(async (tx) => {
    const coils = await lockCoils(tx, d.inputs.map((i) => i.coilId));
    for (const i of d.inputs) {
      const c = coils.get(i.coilId)!;
      assert(c.warehouseId === d.warehouseId, `Coil ${c.coilNo} is not in the selected warehouse.`);
      assert(isSellable(c), `Coil ${c.coilNo} is ${c.status} and cannot be processed.`);
      assert(D(i.plannedWeightKg).lte(availableKg(c)), `Coil ${c.coilNo}: planned ${i.plannedWeightKg} kg exceeds available ${availableKg(c).toFixed(3)} kg (reserved stock must be released first).`);
    }
    const busy = await tx.processingInput.findFirst({ where: { coilId: { in: d.inputs.map((i) => i.coilId) }, job: { status: { in: ["DRAFT", "IN_PROGRESS"] } } }, include: { job: true, coil: true } });
    if (busy) throw new AppError(`Coil ${busy.coil.coilNo} is already on open job ${busy.job.jobNo}.`, "CONFLICT");
    const jobNo = await nextNumber(tx, "PROCESSING");
    const job = await tx.processingJob.create({
      data: {
        jobNo,
        processType: d.processType,
        warehouseId: d.warehouseId,
        machine: d.machine,
        operator: d.operator,
        plannedDate: d.plannedDate,
        salesOrderId: d.salesOrderId,
        remarks: d.remarks,
        plan: (d.plan ?? []) as Prisma.InputJsonValue,
        createdById: userId,
        inputs: { create: d.inputs.map((i) => ({ coilId: i.coilId, plannedWeightKg: i.plannedWeightKg })) },
      },
    });
    await audit(tx, { userId, action: "processing.create", entityType: "ProcessingJob", entityId: job.id, summary: `Created ${jobNo} (${d.processType})` });
    return job;
  });
}

/** Moves parent coils into IN_PROCESSING so they cannot be sold/dispatched meanwhile. */
export async function startProcessingJob(jobId: string, userId: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ProcessingJob" WHERE id = ${jobId} FOR UPDATE`;
    const job = await tx.processingJob.findUniqueOrThrow({ where: { id: jobId }, include: { inputs: true } });
    assert(job.status === "DRAFT", `Job ${job.jobNo} is ${job.status}.`);
    const coils = await lockCoils(tx, job.inputs.map((i) => i.coilId));
    for (const inp of job.inputs) {
      const c = coils.get(inp.coilId)!;
      assert(isSellable(c), `Coil ${c.coilNo} is ${c.status} and cannot be processed.`);
      assert(D(inp.plannedWeightKg).lte(availableKg(c)), `Coil ${c.coilNo} no longer has ${inp.plannedWeightKg} kg available.`);
      await changeCoil(tx, c, { status: "IN_PROCESSING" }, { type: "STATUS_CHANGE", refType: "PROCESSING", refId: job.id, refNo: job.jobNo, notes: "Sent for processing", userId });
    }
    await tx.processingJob.update({ where: { id: jobId }, data: { status: "IN_PROGRESS", startedAt: new Date() } });
    await audit(tx, { userId, action: "processing.start", entityType: "ProcessingJob", entityId: jobId, summary: `Started ${job.jobNo}` });
  });
}

export const completeSchema = z.object({
  inputs: z.array(z.object({ coilId: z.string(), consumedWeightKg: z.coerce.number().min(0) })).min(1),
  outputs: z
    .array(
      z.object({
        parentCoilId: optStr,
        productId: optStr,
        coilNo: optStr,
        thicknessMm: optDec,
        widthMm: optDec,
        lengthMm: optDec,
        pieces: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().int().positive().optional()),
        weightKg: z.coerce.number().positive("Output weight must be greater than 0"),
        locationId: optStr,
        isResidual: z.boolean().optional(),
      }),
    )
    .min(1, "Record at least one output"),
  scrap: z.array(z.object({ scrapType: z.string().min(1), weightKg: z.coerce.number().min(0), notes: optStr })).default([]),
  remarks: optStr,
  overrideLossTolerance: z.boolean().optional(),
});

/**
 * Completes a processing job: consumes parent weight, creates child coils linked to parents,
 * records scrap and loss. Enforces mass balance: consumed = outputs + scrap + loss, loss ≥ 0.
 */
export async function completeProcessingJob(jobId: string, input: unknown, userId: string) {
  const d = completeSchema.parse(input);
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ProcessingJob" WHERE id = ${jobId} FOR UPDATE`;
    const job = await tx.processingJob.findUniqueOrThrow({ where: { id: jobId }, include: { inputs: true, warehouse: true } });
    assert(job.status === "IN_PROGRESS", `Job ${job.jobNo} must be in progress to complete (currently ${job.status}).`);
    const jobCoilIds = new Set(job.inputs.map((i) => i.coilId));
    for (const i of d.inputs) assert(jobCoilIds.has(i.coilId), "Consumption recorded for a coil that is not an input of this job.");
    const coils = await lockCoils(tx, [...jobCoilIds]);

    const consumed = d.inputs.reduce((s, i) => s.plus(D(i.consumedWeightKg)), ZERO);
    const outTotal = d.outputs.reduce((s, o) => s.plus(D(o.weightKg)), ZERO);
    const scrapTotal = d.scrap.reduce((s, x) => s.plus(D(x.weightKg)), ZERO);
    assert(consumed.gt(0), "Consumed weight must be greater than 0.");
    const loss = consumed.minus(outTotal).minus(scrapTotal);
    if (loss.isNegative()) {
      throw new AppError(`Mass balance error: outputs (${outTotal} kg) + scrap (${scrapTotal} kg) exceed consumed weight (${consumed} kg) by ${loss.neg()} kg.`, "MASS_BALANCE");
    }
    const settings = await getSettings(tx);
    const lossPct = loss.div(consumed).mul(100);
    if (lossPct.gt(settings.processing.lossTolerancePct) && !d.overrideLossTolerance) {
      throw new AppError(`Unaccounted loss is ${loss.toFixed(3)} kg (${lossPct.toFixed(2)}%), above the ${settings.processing.lossTolerancePct}% tolerance. Record it as scrap or confirm the override.`, "LOSS_TOLERANCE");
    }

    // Consume parents
    const parentCostPerKg = new Map<string, Prisma.Decimal | null>();
    for (const i of d.inputs) {
      const c = coils.get(i.coilId)!;
      assert(c.status === "IN_PROCESSING", `Coil ${c.coilNo} is not in processing.`);
      const w = D(i.consumedWeightKg);
      if (w.gt(D(c.currentWeightKg).minus(D(c.reservedWeightKg)))) throw new AppError(`Coil ${c.coilNo}: consumed ${w} kg exceeds its unreserved remaining weight ${D(c.currentWeightKg).minus(D(c.reservedWeightKg))} kg.`, "INSUFFICIENT_STOCK");
      const newCurrent = D(c.currentWeightKg).minus(w);
      const status = newCurrent.isZero() ? "CONSUMED" : settleStatus({ status: "AVAILABLE", currentWeightKg: newCurrent, originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) });
      const upd = await changeCoil(tx, c, { weightDelta: w.neg(), status }, {
        type: "PROCESSING_CONSUMPTION", refType: "PROCESSING", refId: job.id, refNo: job.jobNo,
        notes: `${job.processType.replace("_", " ").toLowerCase()} consumption${newCurrent.gt(0) ? `; ${newCurrent} kg residual remains on parent` : ""}`,
        userId,
      });
      coils.set(c.id, upd);
      await tx.processingInput.update({ where: { jobId_coilId: { jobId, coilId: c.id } }, data: { consumedWeightKg: w, weightBeforeKg: c.currentWeightKg } });
      parentCostPerKg.set(c.id, c.costPerKg);
    }
    // Any job input not listed in d.inputs returns to stock untouched
    for (const inp of job.inputs) {
      if (!d.inputs.some((i) => i.coilId === inp.coilId)) {
        const c = coils.get(inp.coilId)!;
        if (c.status === "IN_PROCESSING") {
          const st = settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) });
          await changeCoil(tx, c, { status: st }, { type: "STATUS_CHANGE", refType: "PROCESSING", refId: job.id, refNo: job.jobNo, notes: "Not processed; returned to stock", userId });
        }
      }
    }

    // Cost allocation: child cost/kg = parent cost × consumed ÷ good output (scrap & loss absorbed)
    const defaultParent = coils.get(d.inputs.find((i) => D(i.consumedWeightKg).gt(0))?.coilId ?? d.inputs[0].coilId)!;
    const childCount = new Map<string, number>();
    const created: InventoryCoil[] = [];
    for (const o of d.outputs) {
      const parent = coils.get(o.parentCoilId ?? defaultParent.id);
      assert(parent && jobCoilIds.has(parent.id), "Output references a parent coil that is not part of this job.");
      let coilNo = o.coilNo;
      if (coilNo) {
        const exists = await tx.inventoryCoil.findUnique({ where: { coilNo }, select: { id: true } });
        if (exists) throw new AppError(`Coil ID ${coilNo} already exists.`, "DUPLICATE");
      } else {
        let n = childCount.get(parent.id) ?? (await tx.inventoryCoil.count({ where: { parentCoilId: parent.id } }));
        do {
          n += 1;
          coilNo = `${parent.coilNo}-${String(n).padStart(2, "0")}`;
        } while (await tx.inventoryCoil.findUnique({ where: { coilNo }, select: { id: true } }));
        childCount.set(parent.id, n);
      }
      if (o.locationId) {
        const loc = await tx.location.findUniqueOrThrow({ where: { id: o.locationId } });
        assert(loc.warehouseId === job.warehouseId, `Location ${loc.code} is not in ${job.warehouse.name}.`);
      }
      const pc = parentCostPerKg.get(parent.id) ?? parent.costPerKg;
      const costPerKg = pc ? D(pc).mul(consumed).div(outTotal).toDecimalPlaces(2) : null;
      const child = await tx.inventoryCoil.create({
        data: {
          coilNo,
          productId: o.productId ?? parent.productId,
          grade: parent.grade,
          thicknessMm: o.thicknessMm ?? parent.thicknessMm,
          widthMm: o.widthMm ?? parent.widthMm,
          lengthMm: o.lengthMm ?? (job.processType === "CUT_TO_LENGTH" ? null : parent.lengthMm),
          coating: parent.coating,
          surfaceFinish: parent.surfaceFinish,
          innerDiameterMm: parent.innerDiameterMm,
          pieces: o.pieces,
          originalWeightKg: o.weightKg,
          currentWeightKg: o.weightKg,
          status: "AVAILABLE",
          qualityStatus: "OK",
          warehouseId: job.warehouseId,
          locationId: o.locationId,
          supplierId: parent.supplierId,
          millId: parent.millId,
          purchaseOrderId: parent.purchaseOrderId,
          supplierInvoiceNo: parent.supplierInvoiceNo,
          heatNo: parent.heatNo,
          batchNo: parent.batchNo,
          lotNo: parent.lotNo,
          parentCoilId: parent.id,
          sourceJobId: job.id,
          receivedAt: new Date(),
          costPerKg,
          isDemo: parent.isDemo,
          remarks: o.isResidual ? "Residual from processing" : null,
        },
      });
      await tx.processingOutput.create({
        data: { jobId, coilId: child.id, productId: child.productId, thicknessMm: child.thicknessMm, widthMm: child.widthMm, lengthMm: child.lengthMm, pieces: o.pieces, weightKg: o.weightKg, locationId: o.locationId, isResidual: o.isResidual ?? false },
      });
      await recordCoilCreated(tx, child, { type: "PROCESSING_OUTPUT", refType: "PROCESSING", refId: job.id, refNo: job.jobNo, notes: `Output of ${parent.coilNo}`, userId });
      created.push(child);
    }
    for (const s of d.scrap.filter((x) => x.weightKg > 0)) {
      await tx.scrapRecord.create({ data: { jobId, coilId: defaultParent.id, scrapType: s.scrapType, weightKg: s.weightKg, warehouseId: job.warehouseId, notes: s.notes, createdById: userId } });
    }
    await tx.processingJob.update({
      where: { id: jobId },
      data: { status: "COMPLETED", completedAt: new Date(), completedById: userId, lossKg: loss, remarks: d.remarks ?? job.remarks },
    });
    await audit(tx, {
      userId,
      action: "processing.complete",
      entityType: "ProcessingJob",
      entityId: jobId,
      summary: `Completed ${job.jobNo}: consumed ${consumed} kg → ${created.length} output(s) ${outTotal} kg, scrap ${scrapTotal} kg, loss ${loss} kg`,
      after: { outputs: created.map((c) => c.coilNo) },
    });
    return { outputs: created.map((c) => c.coilNo), lossKg: Number(loss.toString()) };
  });
}

export async function cancelProcessingJob(jobId: string, userId: string, reason: string) {
  return stockTx(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "ProcessingJob" WHERE id = ${jobId} FOR UPDATE`;
    const job = await tx.processingJob.findUniqueOrThrow({ where: { id: jobId }, include: { inputs: true } });
    assert(job.status === "DRAFT" || job.status === "IN_PROGRESS", "Only draft or in-progress jobs can be cancelled.");
    if (job.status === "IN_PROGRESS") {
      const coils = await lockCoils(tx, job.inputs.map((i) => i.coilId));
      for (const c of coils.values()) {
        if (c.status !== "IN_PROCESSING") continue;
        const st = settleStatus({ status: "AVAILABLE", currentWeightKg: D(c.currentWeightKg), originalWeightKg: D(c.originalWeightKg), reservedWeightKg: D(c.reservedWeightKg) });
        await changeCoil(tx, c, { status: st }, { type: "STATUS_CHANGE", refType: "PROCESSING", refId: job.id, refNo: job.jobNo, notes: `Job cancelled: ${reason}`, userId });
      }
    }
    await tx.processingJob.update({ where: { id: jobId }, data: { status: "CANCELLED", remarks: [job.remarks, `Cancelled: ${reason}`].filter(Boolean).join("\n") } });
    await audit(tx, { userId, action: "processing.cancel", entityType: "ProcessingJob", entityId: jobId, summary: `Cancelled ${job.jobNo}: ${reason}` });
  });
}

/** Full ancestry + descendants for genealogy views. */
export async function coilGenealogy(coilId: string) {
  const ancestors: { id: string; coilNo: string; sourceJobId: string | null }[] = [];
  let cur = await db.inventoryCoil.findUnique({ where: { id: coilId }, select: { id: true, coilNo: true, parentCoilId: true, sourceJobId: true } });
  const seen = new Set<string>();
  while (cur?.parentCoilId && !seen.has(cur.parentCoilId)) {
    seen.add(cur.parentCoilId);
    const p = await db.inventoryCoil.findUnique({ where: { id: cur.parentCoilId }, select: { id: true, coilNo: true, parentCoilId: true, sourceJobId: true } });
    if (!p) break;
    ancestors.unshift({ id: p.id, coilNo: p.coilNo, sourceJobId: p.sourceJobId });
    cur = p;
  }
  type Node = { id: string; coilNo: string; status: string; currentWeightKg: number; originalWeightKg: number; widthMm: number | null; children: Node[] };
  async function descend(id: string, depth: number): Promise<Node[]> {
    if (depth > 6) return [];
    const kids = await db.inventoryCoil.findMany({ where: { parentCoilId: id }, orderBy: { coilNo: "asc" } });
    return Promise.all(
      kids.map(async (k) => ({
        id: k.id, coilNo: k.coilNo, status: k.status,
        currentWeightKg: Number(k.currentWeightKg), originalWeightKg: Number(k.originalWeightKg),
        widthMm: k.widthMm ? Number(k.widthMm) : null,
        children: await descend(k.id, depth + 1),
      })),
    );
  }
  const root = ancestors[0]?.id ?? coilId;
  return { ancestors, root, descendants: await descend(root, 0) };
}

export type { Tx };
