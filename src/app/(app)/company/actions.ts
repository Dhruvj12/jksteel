"use server";

import { run } from "@/server/action";
import { saveCustomer, saveCustomerAddress, deleteCustomerAddress, saveSupplier, saveMill, saveWarehouse, saveLocation } from "@/server/services/parties";

const RV = ["/company", "/inventory", "/orders"];

export async function saveCustomerAction(data: unknown, id?: string) {
  return run("parties.manage", async (u) => ({ id: (await saveCustomer(data, u.id, id)).id }), { message: id ? "Customer updated" : "Customer added", revalidate: RV });
}
export async function saveAddressAction(customerId: string, data: unknown, id?: string) {
  return run("parties.manage", (u) => saveCustomerAddress(customerId, data, u.id, id), { message: "Delivery address saved", revalidate: RV });
}
export async function deleteAddressAction(id: string) {
  return run("parties.manage", (u) => deleteCustomerAddress(id, u.id), { message: "Delivery address removed", revalidate: RV });
}
export async function saveSupplierAction(data: unknown, id?: string) {
  return run("parties.manage", async (u) => ({ id: (await saveSupplier(data, u.id, id)).id }), { message: id ? "Supplier updated" : "Supplier added", revalidate: RV });
}
export async function saveMillAction(data: unknown, id?: string) {
  return run("parties.manage", (u) => saveMill(data, u.id, id), { message: id ? "Mill updated" : "Mill added", revalidate: RV });
}
export async function saveWarehouseAction(data: unknown, id?: string) {
  return run("warehouses.manage", (u) => saveWarehouse(data, u.id, id), { message: id ? "Warehouse updated" : "Warehouse added", revalidate: RV });
}
export async function saveLocationAction(data: unknown, id?: string) {
  return run("warehouses.manage", (u) => saveLocation(data, u.id, id), { message: id ? "Location updated" : "Location added", revalidate: RV });
}
