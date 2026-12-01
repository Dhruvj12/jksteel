"use server";

import { run } from "@/server/action";
import { savePurchaseOrder, transitionPurchaseOrder } from "@/server/services/purchasing";
import { saveSalesOrder, transitionSalesOrder } from "@/server/services/sales";

const RV = ["/", "/orders", "/inventory", "/operations"];

export async function savePurchaseOrderAction(data: unknown, id?: string) {
  return run("purchase.manage", async (u) => {
    const po = await savePurchaseOrder(data, u.id, id);
    return { id: po.id, poNo: po.poNo };
  }, { message: id ? "Purchase order updated" : "Purchase order created", revalidate: RV });
}

export async function transitionPurchaseOrderAction(id: string, action: "submit" | "approve" | "order" | "cancel", note?: string) {
  const perm = action === "approve" ? "purchase.approve" : "purchase.manage";
  const msg = { submit: "Sent for approval", approve: "Purchase order approved", order: "Marked as ordered with the supplier", cancel: "Purchase order cancelled" }[action];
  return run(perm, (u) => transitionPurchaseOrder(id, action, u.id, note), { message: msg, revalidate: RV });
}

export async function saveSalesOrderAction(data: unknown, id?: string) {
  return run("sales.manage", async (u) => {
    const so = await saveSalesOrder(data, u.id, id);
    return { id: so.id, soNo: so.soNo };
  }, { message: id ? "Sales order updated" : "Sales order created", revalidate: RV });
}

export async function transitionSalesOrderAction(id: string, action: "submit" | "confirm" | "cancel" | "complete", note?: string) {
  const perm = action === "confirm" ? "sales.approve" : "sales.manage";
  const msg = { submit: "Sent for approval", confirm: "Sales order confirmed — stock can now be reserved", cancel: "Sales order cancelled", complete: "Sales order closed" }[action];
  return run(perm, (u) => transitionSalesOrder(id, action, u.id, note), { message: msg, revalidate: RV });
}
