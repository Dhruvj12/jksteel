import { z } from "zod";
import { db } from "@/lib/db";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";

const optStr = z.preprocess((v) => (v === "" || v === null ? undefined : v), z.string().trim().optional());
const optNum = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.coerce.number().min(0).optional());

export const productSchema = z.object({
  sku: optStr,
  name: z.string().trim().min(2, "Product name is required"),
  description: optStr,
  categoryId: z.string().min(1, "Category is required"),
  subcategoryId: optStr,
  form: z.enum(["COIL", "SLIT_COIL", "SHEET", "STRIP", "TAPE", "PLATE", "OTHER"]).default("COIL"),
  materialType: optStr,
  steelFamily: optStr,
  grade: optStr,
  standard: optStr,
  baseMetal: optStr,
  coatingType: optStr,
  coatingWeight: optStr,
  surfaceFinish: optStr,
  thicknessMm: optNum,
  widthMm: optNum,
  lengthMm: optNum,
  innerDiameterMm: optNum,
  outerDiameterMm: optNum,
  packaging: optStr,
  uom: z.string().default("KG"),
  secondaryUom: optStr,
  hsnCode: z.preprocess((v) => (v === "" ? undefined : v), z.string().regex(/^\d{4,8}$/, "HSN code must be 4 to 8 digits").optional()),
  barcode: optStr,
  preferredSupplierId: optStr,
  preferredMillId: optStr,
  defaultWarehouseId: optStr,
  reorderLevelKg: optNum,
  minStockKg: optNum,
  maxStockKg: optNum,
  standardCostPerKg: optNum,
  notes: optStr,
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE"),
  attributes: z.record(z.string(), z.string()).optional(), // attributeId -> value
});

export async function saveProduct(input: unknown, userId: string, id?: string) {
  const d = productSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.subcategoryId) {
      const sub = await tx.category.findUniqueOrThrow({ where: { id: d.subcategoryId } });
      assert(sub.parentId === d.categoryId, "Subcategory does not belong to the selected category.");
    }
    // required attributes (product scope) from the category + subcategory
    const reqAttrs = await tx.categoryAttribute.findMany({ where: { categoryId: { in: [d.categoryId, d.subcategoryId].filter(Boolean) as string[] }, scope: "PRODUCT", isRequired: true }, include: { attribute: true } });
    for (const r of reqAttrs) {
      const fallback: Record<string, string | undefined> = { coating_mass: d.coatingWeight, standard: d.standard };
      if (!d.attributes?.[r.attributeId]?.trim() && !fallback[r.attribute.code]) throw new AppError(`${r.attribute.label} is required for this category.`, "VALIDATION");
    }
    const { attributes, sku, ...rest } = d;
    const data = { ...rest, subcategoryId: rest.subcategoryId ?? null };
    let product;
    if (id) {
      const before = await tx.product.findUniqueOrThrow({ where: { id } });
      product = await tx.product.update({ where: { id }, data: { ...data, sku: sku ?? before.sku } });
      await audit(tx, { userId, action: "product.update", entityType: "Product", entityId: id, summary: `Updated ${product.name}`, before, after: product });
    } else {
      const finalSku = sku ?? (await nextNumber(tx, "PRODUCT"));
      const dup = await tx.product.findUnique({ where: { sku: finalSku } });
      assert(!dup, `SKU ${finalSku} already exists.`);
      product = await tx.product.create({ data: { ...data, sku: finalSku } });
      await audit(tx, { userId, action: "product.create", entityType: "Product", entityId: product.id, summary: `Created product ${product.name} (${finalSku})` });
    }
    if (attributes) {
      for (const [attributeId, value] of Object.entries(attributes)) {
        if (!value?.trim()) await tx.productAttributeValue.deleteMany({ where: { productId: product.id, attributeId } });
        else await tx.productAttributeValue.upsert({ where: { productId_attributeId: { productId: product.id, attributeId } }, create: { productId: product.id, attributeId, value: value.trim() }, update: { value: value.trim() } });
      }
    }
    return product;
  });
}

export async function setProductStatus(id: string, status: "ACTIVE" | "INACTIVE" | "ARCHIVED", userId: string) {
  return db.$transaction(async (tx) => {
    const p = await tx.product.update({ where: { id }, data: { status } });
    await audit(tx, { userId, action: `product.${status.toLowerCase()}`, entityType: "Product", entityId: id, summary: `${p.name} set to ${status.toLowerCase()}` });
  });
}

export const categorySchema = z.object({
  name: z.string().trim().min(2),
  code: z.string().trim().min(1).max(20).transform((s) => s.toUpperCase().replace(/[^A-Z0-9-]/g, "-")),
  description: optStr,
  parentId: optStr,
  hsnCode: optStr,
  sortOrder: z.coerce.number().int().default(0),
  isActive: z.coerce.boolean().default(true),
});

export async function saveCategory(input: unknown, userId: string, id?: string) {
  const d = categorySchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.parentId) {
      const parent = await tx.category.findUniqueOrThrow({ where: { id: d.parentId } });
      assert(!parent.parentId, "Subcategories can only be created under a top-level category.");
      assert(parent.id !== id, "A category cannot be its own parent.");
    }
    if (id && d.parentId) {
      const kids = await tx.category.count({ where: { parentId: id } });
      assert(kids === 0, "A category with subcategories cannot become a subcategory.");
    }
    const data = { ...d, parentId: d.parentId ?? null };
    const c = id ? await tx.category.update({ where: { id }, data }) : await tx.category.create({ data });
    await audit(tx, { userId, action: id ? "category.update" : "category.create", entityType: "Category", entityId: c.id, summary: `${id ? "Updated" : "Created"} category ${c.name}` });
    return c;
  });
}

export async function deleteCategory(id: string, userId: string) {
  return db.$transaction(async (tx) => {
    const c = await tx.category.findUniqueOrThrow({ where: { id }, include: { _count: { select: { children: true, productsAsCategory: true, productsAsSubcateg: true } } } });
    assert(c._count.children === 0, "Remove or move its subcategories first.");
    assert(c._count.productsAsCategory + c._count.productsAsSubcateg === 0, "Products use this category. Deactivate it instead.");
    await tx.category.delete({ where: { id } });
    await audit(tx, { userId, action: "category.delete", entityType: "Category", entityId: id, summary: `Deleted category ${c.name}` });
  });
}

export const attributeSchema = z.object({
  code: z.string().trim().min(2).max(40).transform((s) => s.toLowerCase().replace(/[^a-z0-9_]/g, "_")),
  label: z.string().trim().min(2),
  dataType: z.enum(["TEXT", "NUMBER", "SELECT", "BOOLEAN", "DATE"]),
  unit: optStr,
  options: z.preprocess((v) => (typeof v === "string" ? v.split(",").map((s) => s.trim()).filter(Boolean) : v), z.array(z.string()).default([])),
  description: optStr,
  isActive: z.coerce.boolean().default(true),
});

export async function saveAttribute(input: unknown, userId: string, id?: string) {
  const d = attributeSchema.parse(input);
  if (d.dataType === "SELECT") assert(d.options.length > 0, "Add at least one option for a list attribute.");
  return db.$transaction(async (tx) => {
    const a = id ? await tx.attributeDefinition.update({ where: { id }, data: d }) : await tx.attributeDefinition.create({ data: d });
    await audit(tx, { userId, action: id ? "attribute.update" : "attribute.create", entityType: "AttributeDefinition", entityId: a.id, summary: `${id ? "Updated" : "Created"} attribute ${a.label}` });
    return a;
  });
}

export async function setCategoryAttribute(categoryId: string, attributeId: string, cfg: { enabled: boolean; scope?: "PRODUCT" | "COIL"; isRequired?: boolean }, userId: string) {
  return db.$transaction(async (tx) => {
    if (!cfg.enabled) await tx.categoryAttribute.deleteMany({ where: { categoryId, attributeId } });
    else
      await tx.categoryAttribute.upsert({
        where: { categoryId_attributeId: { categoryId, attributeId } },
        create: { categoryId, attributeId, scope: cfg.scope ?? "PRODUCT", isRequired: cfg.isRequired ?? false },
        update: { scope: cfg.scope, isRequired: cfg.isRequired },
      });
    await audit(tx, { userId, action: "category.attributes", entityType: "Category", entityId: categoryId, summary: `Attribute configuration changed` });
  });
}

export const gradeSchema = z.object({ code: z.string().trim().min(1), standard: z.string().trim().default(""), family: optStr, description: optStr, isActive: z.coerce.boolean().default(true) });

export async function saveGrade(input: unknown, userId: string, id?: string) {
  const d = gradeSchema.parse(input);
  return db.$transaction(async (tx) => {
    const g = id ? await tx.grade.update({ where: { id }, data: d }) : await tx.grade.create({ data: d });
    await audit(tx, { userId, action: id ? "grade.update" : "grade.create", entityType: "Grade", entityId: g.id, summary: `${id ? "Updated" : "Added"} grade ${g.code}` });
    return g;
  });
}

export const unitSchema = z.object({ code: z.string().trim().min(1).max(10).transform((s) => s.toUpperCase()), name: z.string().trim().min(1), kind: z.enum(["WEIGHT", "COUNT", "LENGTH", "AREA"]), toKgFactor: optNum, isActive: z.coerce.boolean().default(true) });

export async function saveUnit(input: unknown, userId: string, id?: string) {
  const d = unitSchema.parse(input);
  return db.$transaction(async (tx) => {
    const u = id ? await tx.unit.update({ where: { id }, data: d }) : await tx.unit.create({ data: d });
    await audit(tx, { userId, action: id ? "unit.update" : "unit.create", entityType: "Unit", entityId: u.id, summary: `${id ? "Updated" : "Added"} unit ${u.code}` });
    return u;
  });
}

/** Attributes applicable to a category/subcategory (inherited from the parent). */
export async function attributesFor(categoryId?: string | null, subcategoryId?: string | null) {
  const ids = [categoryId, subcategoryId].filter(Boolean) as string[];
  if (!ids.length) return [];
  const rows = await db.categoryAttribute.findMany({ where: { categoryId: { in: ids }, attribute: { isActive: true } }, include: { attribute: true }, orderBy: { sortOrder: "asc" } });
  const seen = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!seen.has(r.attributeId) || r.categoryId === subcategoryId) seen.set(r.attributeId, r);
  return [...seen.values()];
}
