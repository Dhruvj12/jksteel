import { db } from "@/lib/db";

export async function productFormData() {
  const [categories, grades, warehouses, units] = await Promise.all([
    db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, parentId: true, hsnCode: true } }),
    db.grade.findMany({ where: { isActive: true }, orderBy: [{ family: "asc" }, { code: "asc" }] }),
    db.warehouse.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    db.unit.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
  ]);
  return {
    categories,
    grades: grades.map((g) => ({ value: g.id, label: g.code, sub: [g.standard, g.family].filter(Boolean).join(" · ") })),
    warehouses: warehouses.map((w) => ({ value: w.id, label: w.name })),
    units: units.map((u) => ({ value: u.code, label: `${u.code} · ${u.name}` })),
  };
}
