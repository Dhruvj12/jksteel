import { db } from "@/lib/db";
import { seedBase } from "../prisma/seed";
import { createAndConfirmGrn } from "@/server/services/inward";

let counter = 0;
const uniq = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

/** Wipes the TEST database (TRUNCATE bypasses the append-only row triggers) and re-seeds config. */
export async function resetDb() {
  if (!process.env.DATABASE_URL?.includes("jksteel_test")) throw new Error("Refusing to reset a non-test database");
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
  await seedBase(db, { quiet: true, adminPassword: "TestPassword123" });
}

export async function fixtures() {
  const admin = await db.user.findFirstOrThrow({ where: { email: "admin@jksteel.local" } });
  const tal = await db.warehouse.findUniqueOrThrow({ where: { code: "TAL" } });
  const mum = await db.warehouse.findUniqueOrThrow({ where: { code: "MUM" } });
  const cat = await db.category.findUniqueOrThrow({ where: { code: "GI" } });
  const sub = await db.category.findUniqueOrThrow({ where: { code: "GI-HDG" } });
  const product = await db.product.create({
    data: { sku: `T-GI-${uniq()}`, name: "TEST HDG Coil", categoryId: cat.id, subcategoryId: sub.id, grade: "DX51D", thicknessMm: 1, widthMm: 1250, coatingWeight: "Z275", hsnCode: "72104900", standardCostPerKg: 60 },
  });
  const supplier = await db.supplier.create({ data: { code: `TS-${uniq()}`, name: "TEST Supplier" } });
  const customer = await db.customer.create({ data: { code: `TC-${uniq()}`, name: "TEST Customer Industries", gstin: "27AAACT1234A1Z5" } });
  return { admin, userId: admin.id, tal, mum, product, supplier, customer };
}

export async function inwardCoil(f: Awaited<ReturnType<typeof fixtures>>, weightKg: number, extra: Record<string, unknown> = {}) {
  const r = await createAndConfirmGrn(
    { inwardType: "DIRECT_INWARD", supplierId: f.supplier.id, warehouseId: f.tal.id, items: [{ productId: f.product.id, actualWeightKg: weightKg, costPerKg: 60, ...extra }] },
    f.userId,
  );
  return db.inventoryCoil.findUniqueOrThrow({ where: { coilNo: r.coilNos[0] } });
}

export async function coil(id: string) {
  return db.inventoryCoil.findUniqueOrThrow({ where: { id } });
}

export const n = (v: unknown) => Number(String(v));
