// Idempotent base configuration seed. Safe to re-run: never touches stock or transactions.
//   npm run db:seed
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DEFAULT_ROLES } from "../src/lib/permissions";
import { CATEGORIES, ATTRIBUTES, GRADES, UNITS } from "./seed-data";

const db = new PrismaClient();

export async function seedBase(prisma: PrismaClient = db, opts: { quiet?: boolean; adminPassword?: string } = {}) {
  const log = (...a: unknown[]) => !opts.quiet && console.log(...a);

  for (const r of DEFAULT_ROLES) {
    await prisma.role.upsert({
      where: { name: r.name },
      create: { name: r.name, description: r.description, permissions: r.permissions, isSystem: r.name === "Super Admin" },
      update: r.name === "Super Admin" ? { permissions: r.permissions } : {},
    });
  }
  log(`Roles: ${DEFAULT_ROLES.length}`);

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@jksteel.local").toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existing) {
    const password = opts.adminPassword || process.env.SEED_ADMIN_PASSWORD || `Jk-${crypto.randomBytes(6).toString("base64url")}9`;
    const superAdmin = await prisma.role.findUniqueOrThrow({ where: { name: "Super Admin" } });
    await prisma.user.create({
      data: { email: adminEmail, name: "System Administrator", passwordHash: await bcrypt.hash(password, 12), roleId: superAdmin.id, mustChangePassword: !opts.adminPassword },
    });
    if (!opts.adminPassword) {
      const file = path.resolve("data", "initial-admin-password.txt");
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, `Initial administrator login\nEmail: ${adminEmail}\nPassword: ${password}\n\nYou will be asked to change it at first sign-in. Delete this file afterwards.\n`);
      log(`Admin user created: ${adminEmail} (password written to data/initial-admin-password.txt)`);
    }
  }

  for (const u of UNITS) {
    await prisma.unit.upsert({ where: { code: u.code }, create: u, update: {} });
  }

  for (const a of ATTRIBUTES) {
    await prisma.attributeDefinition.upsert({
      where: { code: a.code },
      create: { code: a.code, label: a.label, dataType: a.dataType, unit: a.unit, options: a.options ?? [], description: a.description },
      update: {},
    });
  }
  const attrs = new Map((await prisma.attributeDefinition.findMany()).map((a) => [a.code, a.id]));

  let order = 0;
  for (const c of CATEGORIES) {
    order += 10;
    const cat = await prisma.category.upsert({
      where: { code: c.code },
      create: { code: c.code, name: c.name, description: c.description, hsnCode: c.hsn, sortOrder: order },
      update: {},
    });
    let so = 0;
    for (const s of c.subs) {
      so += 10;
      await prisma.category.upsert({ where: { code: s.code }, create: { code: s.code, name: s.name, parentId: cat.id, hsnCode: s.hsn ?? c.hsn, sortOrder: so }, update: {} });
    }
    let ao = 0;
    for (const a of c.attributes ?? []) {
      const attributeId = attrs.get(a.code);
      if (!attributeId) continue;
      ao += 10;
      await prisma.categoryAttribute.upsert({
        where: { categoryId_attributeId: { categoryId: cat.id, attributeId } },
        create: { categoryId: cat.id, attributeId, scope: a.scope ?? "PRODUCT", isRequired: a.required ?? false, sortOrder: ao },
        update: {},
      });
    }
  }
  log(`Categories: ${CATEGORIES.length} with ${CATEGORIES.reduce((s, c) => s + c.subs.length, 0)} subcategories`);

  for (const g of GRADES) {
    await prisma.grade.upsert({ where: { code_standard: { code: g.code, standard: g.standard ?? "" } }, create: { ...g, standard: g.standard ?? "" }, update: {} });
  }
  log(`Grades: ${GRADES.length}`);

  // Warehouse suggestions from public information (Mumbai & Taloja units). Edit or deactivate as needed.
  const whs = [
    { code: "MUM", name: "Mumbai", city: "Mumbai", state: "Maharashtra" },
    { code: "TAL", name: "Taloja", city: "Taloja, Navi Mumbai", state: "Maharashtra" },
  ];
  for (const w of whs) {
    const wh = await prisma.warehouse.upsert({ where: { code: w.code }, create: w, update: {} });
    for (const l of [
      { code: "RCV", name: "Receiving bay", type: "STAGING" as const },
      { code: "DSP", name: "Dispatch bay", type: "STAGING" as const },
    ]) {
      await prisma.location.upsert({ where: { warehouseId_code: { warehouseId: wh.id, code: l.code } }, create: { ...l, warehouseId: wh.id }, update: {} });
    }
  }

  const company = await prisma.setting.findUnique({ where: { key: "company" } });
  if (!company) {
    await prisma.setting.create({
      data: {
        key: "company",
        value: {
          name: "J K Steel Strips LLP",
          legalName: "J K Steel Strips LLP",
          gstin: "27AALFJ0253F1ZJ",
          address: "1130, 11th Floor, Hubtown Solaris, N S Phadke Marg, Andheri East, Mumbai 400069, Maharashtra",
          phone: "",
          email: "",
          stateCode: "27",
          note: "Pre-filled from the company's public website. Please verify in Admin → System Settings.",
        },
      },
    });
  }
  log("Base configuration seeded.");
}

if (process.argv[1] && /seed\.ts$/.test(process.argv[1])) {
  seedBase()
    .then(() => db.$disconnect())
    .catch(async (e) => {
      console.error(e);
      await db.$disconnect();
      process.exit(1);
    });
}
