// Company database: customers, suppliers, mills, warehouses and locations.
import { z } from "zod";
import { db } from "@/lib/db";
import { assert } from "../errors";
import { audit } from "../audit";
import { nextNumber } from "../numbering";
import { isValidGstin } from "../ewaybill/parse";

const optStr = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.string().trim().optional());
const status = z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).default("ACTIVE");
const gstin = z.preprocess(
  (v) => (typeof v === "string" ? v.trim().toUpperCase() || undefined : v),
  z.string().optional().refine((g) => !g || isValidGstin(g), "GSTIN is not valid (15 characters, checksum must match)"),
);
const n = <T,>(v: T | undefined) => (v === undefined ? null : v);

export const customerSchema = z.object({
  code: optStr,
  name: z.string().trim().min(2, "Name is required"),
  gstin,
  billingAddress: optStr,
  state: optStr,
  contactPerson: optStr,
  phone: optStr,
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().email("Invalid email").optional()),
  paymentTerms: optStr,
  notes: optStr,
  status,
});

export async function saveCustomer(input: unknown, userId: string, id?: string) {
  const d = customerSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.gstin) {
      const dup = await tx.customer.findFirst({ where: { gstin: d.gstin, id: id ? { not: id } : undefined } });
      assert(!dup, `Customer ${dup?.name} already uses GSTIN ${d.gstin}.`);
    }
    const data = { name: d.name, gstin: n(d.gstin), billingAddress: n(d.billingAddress), state: n(d.state), contactPerson: n(d.contactPerson), phone: n(d.phone), email: n(d.email), paymentTerms: n(d.paymentTerms), notes: n(d.notes), status: d.status };
    if (id) {
      const c = await tx.customer.update({ where: { id }, data: { ...data, code: d.code ?? undefined } });
      await audit(tx, { userId, action: "customer.update", entityType: "Customer", entityId: id, summary: `Updated customer ${c.name}` });
      return c;
    }
    const code = d.code ?? (await nextNumber(tx, "CUSTOMER"));
    const c = await tx.customer.create({ data: { ...data, code } });
    await audit(tx, { userId, action: "customer.create", entityType: "Customer", entityId: c.id, summary: `Created customer ${c.name}` });
    return c;
  });
}

export const addressSchema = z.object({
  label: z.string().trim().min(1, "Label is required"),
  address: z.string().trim().min(3, "Address is required"),
  city: optStr,
  state: optStr,
  pincode: optStr,
  gstin,
  isDefault: z.coerce.boolean().default(false),
});

export async function saveCustomerAddress(customerId: string, input: unknown, userId: string, id?: string) {
  const d = addressSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.isDefault) await tx.customerAddress.updateMany({ where: { customerId }, data: { isDefault: false } });
    const data = { label: d.label, address: d.address, city: n(d.city), state: n(d.state), pincode: n(d.pincode), gstin: n(d.gstin), isDefault: d.isDefault };
    const a = id ? await tx.customerAddress.update({ where: { id }, data }) : await tx.customerAddress.create({ data: { ...data, customerId } });
    await audit(tx, { userId, action: "customer.address", entityType: "Customer", entityId: customerId, summary: `${id ? "Updated" : "Added"} delivery address ${d.label}` });
    return a;
  });
}

export async function deleteCustomerAddress(id: string, userId: string) {
  return db.$transaction(async (tx) => {
    const a = await tx.customerAddress.delete({ where: { id } });
    await audit(tx, { userId, action: "customer.address.delete", entityType: "Customer", entityId: a.customerId, summary: `Removed delivery address ${a.label}` });
  });
}

export const supplierSchema = z.object({
  code: optStr,
  name: z.string().trim().min(2, "Name is required"),
  gstin,
  address: optStr,
  city: optStr,
  state: optStr,
  country: z.preprocess((v) => (v === "" || v == null ? "India" : v), z.string().trim()),
  contactPerson: optStr,
  phone: optStr,
  email: z.preprocess((v) => (v === "" ? undefined : v), z.string().email("Invalid email").optional()),
  paymentTerms: optStr,
  productsNote: optStr,
  notes: optStr,
  status,
  millIds: z.array(z.string()).optional(),
});

export async function saveSupplier(input: unknown, userId: string, id?: string) {
  const d = supplierSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.gstin) {
      const dup = await tx.supplier.findFirst({ where: { gstin: d.gstin, id: id ? { not: id } : undefined } });
      assert(!dup, `Supplier ${dup?.name} already uses GSTIN ${d.gstin}.`);
    }
    const data = { name: d.name, gstin: n(d.gstin), address: n(d.address), city: n(d.city), state: n(d.state), country: d.country, contactPerson: n(d.contactPerson), phone: n(d.phone), email: n(d.email), paymentTerms: n(d.paymentTerms), productsNote: n(d.productsNote), notes: n(d.notes), status: d.status };
    let s;
    if (id) {
      s = await tx.supplier.update({ where: { id }, data: { ...data, code: d.code ?? undefined } });
      await audit(tx, { userId, action: "supplier.update", entityType: "Supplier", entityId: id, summary: `Updated supplier ${s.name}` });
    } else {
      const code = d.code ?? (await nextNumber(tx, "SUPPLIER"));
      s = await tx.supplier.create({ data: { ...data, code } });
      await audit(tx, { userId, action: "supplier.create", entityType: "Supplier", entityId: s.id, summary: `Created supplier ${s.name}` });
    }
    if (d.millIds) {
      await tx.supplierMill.deleteMany({ where: { supplierId: s.id } });
      if (d.millIds.length) await tx.supplierMill.createMany({ data: d.millIds.map((millId) => ({ supplierId: s.id, millId })) });
    }
    return s;
  });
}

export const millSchema = z.object({ code: optStr, name: z.string().trim().min(2, "Name is required"), country: optStr, notes: optStr, status });

export async function saveMill(input: unknown, userId: string, id?: string) {
  const d = millSchema.parse(input);
  return db.$transaction(async (tx) => {
    const data = { name: d.name, country: n(d.country), notes: n(d.notes), status: d.status };
    if (id) {
      const m = await tx.mill.update({ where: { id }, data: { ...data, code: d.code ?? undefined } });
      await audit(tx, { userId, action: "mill.update", entityType: "Mill", entityId: id, summary: `Updated mill ${m.name}` });
      return m;
    }
    const code = d.code ?? (await nextNumber(tx, "MILL"));
    const m = await tx.mill.create({ data: { ...data, code } });
    await audit(tx, { userId, action: "mill.create", entityType: "Mill", entityId: m.id, summary: `Created mill ${m.name}` });
    return m;
  });
}

export const warehouseSchema = z.object({
  code: z.string().trim().min(2, "Code is required").max(8, "Keep the code short (max 8); it appears in coil IDs").regex(/^[A-Z0-9]+$/i, "Letters and digits only").transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2, "Name is required"),
  address: optStr,
  city: optStr,
  state: optStr,
  gstin,
  isActive: z.coerce.boolean().default(true),
});

export async function saveWarehouse(input: unknown, userId: string, id?: string) {
  const d = warehouseSchema.parse(input);
  return db.$transaction(async (tx) => {
    const data = { code: d.code, name: d.name, address: n(d.address), city: n(d.city), state: n(d.state), gstin: n(d.gstin), isActive: d.isActive };
    if (id) {
      const before = await tx.warehouse.findUniqueOrThrow({ where: { id } });
      if (before.code !== d.code) {
        const coils = await tx.inventoryCoil.count({ where: { warehouseId: id } });
        assert(coils === 0, "The warehouse code cannot be changed once coils have been recorded (it is part of their Coil IDs).");
      }
      if (!d.isActive && before.isActive) {
        const onHand = await tx.inventoryCoil.count({ where: { warehouseId: id, currentWeightKg: { gt: 0 }, status: { notIn: ["DISPATCHED", "CONSUMED", "ARCHIVED"] } } });
        assert(onHand === 0, `This warehouse still holds ${onHand} coil(s). Transfer them out before deactivating.`);
      }
      const w = await tx.warehouse.update({ where: { id }, data });
      await audit(tx, { userId, action: "warehouse.update", entityType: "Warehouse", entityId: id, summary: `Updated warehouse ${w.name}` });
      return w;
    }
    const w = await tx.warehouse.create({ data });
    await audit(tx, { userId, action: "warehouse.create", entityType: "Warehouse", entityId: w.id, summary: `Created warehouse ${w.name}` });
    return w;
  });
}

export const locationSchema = z.object({
  warehouseId: z.string().min(1, "Warehouse is required"),
  parentId: optStr,
  code: z.string().trim().min(1, "Code is required").max(20).transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1, "Name is required"),
  type: z.enum(["ZONE", "BAY", "RACK", "SHELF", "COIL_SLOT", "YARD", "STAGING", "OTHER"]).default("BAY"),
  capacityKg: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().positive().optional()),
  isActive: z.coerce.boolean().default(true),
});

export async function saveLocation(input: unknown, userId: string, id?: string) {
  const d = locationSchema.parse(input);
  return db.$transaction(async (tx) => {
    if (d.parentId) {
      const p = await tx.location.findUniqueOrThrow({ where: { id: d.parentId } });
      assert(p.warehouseId === d.warehouseId, "Parent location must be in the same warehouse.");
      assert(p.id !== id, "A location cannot be its own parent.");
    }
    const data = { warehouseId: d.warehouseId, parentId: d.parentId ?? null, code: d.code, name: d.name, type: d.type, capacityKg: d.capacityKg ?? null, isActive: d.isActive };
    if (id) {
      const before = await tx.location.findUniqueOrThrow({ where: { id } });
      if (before.warehouseId !== d.warehouseId) {
        const coils = await tx.inventoryCoil.count({ where: { locationId: id } });
        assert(coils === 0, "Coils are stored here; a location cannot be moved to another warehouse.");
      }
      if (!d.isActive && before.isActive) {
        const coils = await tx.inventoryCoil.count({ where: { locationId: id, status: { notIn: ["DISPATCHED", "CONSUMED", "ARCHIVED"] } } });
        assert(coils === 0, `${coils} coil(s) are still stored at ${before.code}. Move them first.`);
      }
      const l = await tx.location.update({ where: { id }, data });
      await audit(tx, { userId, action: "location.update", entityType: "Location", entityId: id, summary: `Updated location ${l.code}` });
      return l;
    }
    const l = await tx.location.create({ data });
    await audit(tx, { userId, action: "location.create", entityType: "Location", entityId: l.id, summary: `Created location ${l.code}` });
    return l;
  });
}
