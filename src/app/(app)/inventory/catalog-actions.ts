"use server";

import { run } from "@/server/action";
import { saveProduct, setProductStatus, saveCategory, deleteCategory, saveAttribute, setCategoryAttribute, saveGrade, saveUnit } from "@/server/services/catalog";

export async function saveProductAction(data: unknown, id?: string) {
  return run("products.manage", async (u) => {
    const p = await saveProduct(data, u.id, id);
    return { id: p.id };
  }, { message: id ? "Product updated" : "Product created" });
}
export async function setProductStatusAction(id: string, status: "ACTIVE" | "INACTIVE" | "ARCHIVED") {
  return run("products.manage", (u) => setProductStatus(id, status, u.id), { message: `Product ${status.toLowerCase()}` });
}
export async function saveCategoryAction(data: unknown, id?: string) {
  return run("products.manage", (u) => saveCategory(data, u.id, id), { message: "Category saved" });
}
export async function deleteCategoryAction(id: string) {
  return run("products.manage", (u) => deleteCategory(id, u.id), { message: "Category deleted" });
}
export async function saveAttributeAction(data: unknown, id?: string) {
  return run("products.manage", (u) => saveAttribute(data, u.id, id), { message: "Attribute saved" });
}
export async function setCategoryAttributeAction(categoryId: string, attributeId: string, cfg: { enabled: boolean; scope?: "PRODUCT" | "COIL"; isRequired?: boolean }) {
  return run("products.manage", (u) => setCategoryAttribute(categoryId, attributeId, cfg, u.id), { message: "Updated" });
}
export async function saveGradeAction(data: unknown, id?: string) {
  return run("products.manage", (u) => saveGrade(data, u.id, id), { message: "Grade saved" });
}
export async function saveUnitAction(data: unknown, id?: string) {
  return run("admin.settings", (u) => saveUnit(data, u.id, id), { message: "Unit saved" });
}
