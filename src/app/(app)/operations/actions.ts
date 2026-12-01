"use server";

import { run } from "@/server/action";
import { saveGrnDraft, confirmGrn, cancelGrnDraft } from "@/server/services/inward";
import { saveDispatch, updateDispatchTransport, markDispatchReady, cancelDispatch, confirmDispatch } from "@/server/services/dispatch";
import { createProcessingJob, startProcessingJob, completeProcessingJob, cancelProcessingJob } from "@/server/services/processing";
import { createTransfer, dispatchTransfer, receiveTransfer, cancelTransfer, receiveCustomerReturn, inspectReturn, sendSupplierReturn } from "@/server/services/stock-ops";
import { runExtraction, updateEwayBillFields, linkDispatch, unlinkDispatch, confirmFromEwayBill, rejectEwayBill, revalidate } from "@/server/ewaybill/service";

const RV = ["/", "/operations", "/inventory", "/orders"];

// ---- Inward / GRN -------------------------------------------------------------
export async function saveGrnAction(data: unknown, id?: string) {
  return run("inward.create", async (u) => ({ id: (await saveGrnDraft(data, u.id, id)).id }), { message: id ? "Draft GRN updated" : "Draft GRN saved — confirm it to add the coils to stock", revalidate: RV });
}
export async function confirmGrnAction(id: string) {
  return run("inward.confirm", async (u) => {
    const r = await confirmGrn(id, u.id);
    return r;
  }, { message: "GRN confirmed — coils added to stock", revalidate: RV });
}
export async function cancelGrnAction(id: string) {
  return run("inward.create", (u) => cancelGrnDraft(id, u.id), { message: "Draft GRN cancelled", revalidate: RV });
}

// ---- Dispatch -----------------------------------------------------------------
export async function saveDispatchAction(data: unknown, id?: string) {
  return run("dispatch.create", async (u) => ({ id: (await saveDispatch(data, u.id, id)).id }), { message: id ? "Dispatch updated" : "Dispatch created — stock is deducted only when you confirm it", revalidate: RV });
}
export async function updateDispatchTransportAction(id: string, data: { vehicleNo?: string; transporter?: string; lrNo?: string; challanNo?: string; invoiceNo?: string; invoiceDate?: string; actualWeights?: Record<string, number> }) {
  return run("dispatch.create", (u) => updateDispatchTransport(id, { ...data, invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : data.invoiceDate === "" ? null : undefined }, u.id), { message: "Transport details saved", revalidate: RV });
}
export async function markDispatchReadyAction(id: string) {
  return run("dispatch.create", (u) => markDispatchReady(id, u.id), { message: "Marked ready for confirmation", revalidate: RV });
}
export async function cancelDispatchAction(id: string, reason?: string) {
  return run("dispatch.create", (u) => cancelDispatch(id, u.id, reason ?? "Cancelled"), { message: "Dispatch cancelled", revalidate: RV });
}
export async function confirmDispatchAction(id: string, withoutEwayBill?: boolean) {
  return run("dispatch.confirm", async (u) => confirmDispatch(id, u.id, { allowWithoutEwayBill: withoutEwayBill }), { message: "Dispatch confirmed — stock deducted", revalidate: RV });
}

// ---- E-Way Bills ----------------------------------------------------------------
export async function reextractEwbAction(id: string) {
  return run("ewaybill.upload", (u) => runExtraction(id, u.id).then(() => revalidate(id)), { message: "Document read again", revalidate: RV });
}
export async function saveEwbFieldsAction(id: string, data: unknown) {
  return run("ewaybill.verify", (u) => updateEwayBillFields(id, data, u.id), { message: "E-Way Bill details saved and re-checked", revalidate: RV });
}
export async function linkEwbAction(id: string, dispatchId: string) {
  return run("ewaybill.verify", (u) => linkDispatch(id, dispatchId, u.id), { message: "Linked to dispatch and re-checked", revalidate: RV });
}
export async function unlinkEwbAction(id: string) {
  return run("ewaybill.verify", (u) => unlinkDispatch(id, u.id), { message: "Unlinked from dispatch", revalidate: RV });
}
export async function confirmEwbAction(id: string) {
  return run(["ewaybill.verify", "dispatch.confirm"], (u) => confirmFromEwayBill(id, u.id), { message: "Dispatch confirmed from the E-Way Bill — stock deducted", revalidate: RV });
}
export async function rejectEwbAction(id: string, reason?: string) {
  return run("ewaybill.verify", (u) => rejectEwayBill(id, reason ?? "", u.id), { message: "E-Way Bill rejected", revalidate: RV });
}

// ---- Processing -------------------------------------------------------------------
export async function createJobAction(data: unknown) {
  return run("processing.manage", async (u) => ({ id: (await createProcessingJob(data, u.id)).id }), { message: "Processing job created", revalidate: RV });
}
export async function startJobAction(id: string) {
  return run("processing.manage", (u) => startProcessingJob(id, u.id), { message: "Job started — parent coils are now in processing", revalidate: RV });
}
export async function completeJobAction(id: string, data: unknown) {
  return run("processing.complete", (u) => completeProcessingJob(id, data, u.id), { message: "Job completed — output coils added to stock", revalidate: RV });
}
export async function cancelJobAction(id: string, reason?: string) {
  return run("processing.manage", (u) => cancelProcessingJob(id, u.id, reason ?? "Cancelled"), { message: "Job cancelled", revalidate: RV });
}

// ---- Transfers --------------------------------------------------------------------
export async function createTransferAction(data: unknown) {
  return run("transfers.manage", async (u) => ({ id: (await createTransfer(data, u.id)).id }), { message: "Transfer requested", revalidate: RV });
}
export async function dispatchTransferAction(id: string) {
  return run("transfers.manage", (u) => dispatchTransfer(id, u.id), { message: "Transfer dispatched — coils are in transit", revalidate: RV });
}
export async function receiveTransferAction(id: string) {
  return run("transfers.manage", (u) => receiveTransfer(id, u.id), { message: "Transfer received", revalidate: RV });
}
export async function cancelTransferAction(id: string, reason?: string) {
  return run("transfers.manage", (u) => cancelTransfer(id, u.id, reason ?? "Cancelled"), { message: "Transfer cancelled", revalidate: RV });
}

// ---- Returns ----------------------------------------------------------------------
export async function customerReturnAction(data: unknown) {
  return run("returns.manage", async (u) => ({ id: (await receiveCustomerReturn(data, u.id)).id }), { message: "Return received — coils are on hold until inspected", revalidate: RV });
}
export async function supplierReturnAction(data: unknown) {
  return run("returns.manage", async (u) => ({ id: (await sendSupplierReturn(data, u.id)).id }), { message: "Return to supplier recorded", revalidate: RV });
}
export async function inspectReturnAction(id: string, decisions: { itemId: string; condition: "GOOD" | "DAMAGED" | "REJECTED"; note?: string }[]) {
  return run("returns.manage", (u) => inspectReturn(id, decisions, u.id), { message: "Inspection recorded", revalidate: RV });
}
