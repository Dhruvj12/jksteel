// Users, roles, system settings and numbering.
import { z } from "zod";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, validatePasswordStrength } from "@/lib/auth";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { AppError, assert } from "../errors";
import { audit } from "../audit";
import { DEFAULT_NUMBERING, getNumberingSchemes, type NumberingScheme } from "../numbering";
import { getSettings, saveSettingsSection, type AppSettings } from "./settings";

const optStr = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : v), z.string().trim().optional());

/** Generates a readable temporary password that satisfies the strength rules. */
export function tempPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
  const digits = "23456789";
  const pick = (s: string, n: number) => Array.from(crypto.randomBytes(n), (b) => s[b % s.length]).join("");
  return `${pick(alphabet, 6)}-${pick(digits, 2)}${pick(alphabet, 2)}-${pick(digits, 2)}`;
}

export const userSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  phone: optStr,
  roleId: z.string().min(1, "Role is required"),
  isActive: z.coerce.boolean().default(true),
});

async function superAdminGuard(excludeUserId: string, next: { roleId?: string; isActive?: boolean }) {
  const sa = await db.role.findUnique({ where: { name: "Super Admin" } });
  if (!sa) return;
  const target = await db.user.findUniqueOrThrow({ where: { id: excludeUserId } });
  const losing = target.roleId === sa.id && target.isActive && ((next.roleId && next.roleId !== sa.id) || next.isActive === false);
  if (!losing) return;
  const others = await db.user.count({ where: { roleId: sa.id, isActive: true, id: { not: excludeUserId } } });
  assert(others > 0, "At least one active Super Admin must remain.");
}

export async function createUser(input: unknown, actorId: string) {
  const d = userSchema.parse(input);
  const exists = await db.user.findUnique({ where: { email: d.email } });
  assert(!exists, "A user with this email already exists.");
  const password = tempPassword();
  const u = await db.$transaction(async (tx) => {
    const u = await tx.user.create({ data: { name: d.name, email: d.email, phone: d.phone ?? null, roleId: d.roleId, isActive: d.isActive, passwordHash: await hashPassword(password), mustChangePassword: true } });
    await audit(tx, { userId: actorId, action: "user.create", entityType: "User", entityId: u.id, summary: `Created user ${d.email}` });
    return u;
  });
  return { id: u.id, tempPassword: password };
}

export async function updateUser(id: string, input: unknown, actorId: string) {
  const d = userSchema.parse(input);
  await superAdminGuard(id, { roleId: d.roleId, isActive: d.isActive });
  if (id === actorId) assert(d.isActive, "You cannot deactivate your own account.");
  const dup = await db.user.findFirst({ where: { email: d.email, id: { not: id } } });
  assert(!dup, "Another user already uses this email.");
  return db.$transaction(async (tx) => {
    const before = await tx.user.findUniqueOrThrow({ where: { id } });
    const roleOrActiveChanged = before.roleId !== d.roleId || before.isActive !== d.isActive;
    const u = await tx.user.update({
      where: { id },
      data: { name: d.name, email: d.email, phone: d.phone ?? null, roleId: d.roleId, isActive: d.isActive, ...(roleOrActiveChanged ? { sessionVersion: { increment: 1 } } : {}) },
    });
    await audit(tx, { userId: actorId, action: "user.update", entityType: "User", entityId: id, before: { roleId: before.roleId, isActive: before.isActive, email: before.email }, after: { roleId: d.roleId, isActive: d.isActive, email: d.email }, summary: `Updated user ${u.email}` });
    return u;
  });
}

export async function resetUserPassword(id: string, actorId: string) {
  const password = tempPassword();
  await db.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id }, data: { passwordHash: await hashPassword(password), mustChangePassword: true, failedLogins: 0, lockedUntil: null, sessionVersion: { increment: 1 } } });
    await audit(tx, { userId: actorId, action: "user.reset_password", entityType: "User", entityId: id, summary: `Reset password for ${u.email}` });
  });
  return { tempPassword: password };
}

export async function unlockUser(id: string, actorId: string) {
  await db.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id }, data: { failedLogins: 0, lockedUntil: null } });
    await audit(tx, { userId: actorId, action: "user.unlock", entityType: "User", entityId: id, summary: `Unlocked ${u.email}` });
  });
}

export async function signOutEverywhere(id: string, actorId: string) {
  await db.$transaction(async (tx) => {
    const u = await tx.user.update({ where: { id }, data: { sessionVersion: { increment: 1 } } });
    await audit(tx, { userId: actorId, action: "user.signout_all", entityType: "User", entityId: id, summary: `Signed out all sessions for ${u.email}` });
  });
}

export const roleSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  description: optStr,
  permissions: z.array(z.string()).default([]),
});

export async function saveRole(input: unknown, actorId: string, id?: string) {
  const d = roleSchema.parse(input);
  const perms = [...new Set(d.permissions)].filter((p) => ALL_PERMISSIONS.includes(p));
  return db.$transaction(async (tx) => {
    if (id) {
      const before = await tx.role.findUniqueOrThrow({ where: { id } });
      if (before.name === "Super Admin") {
        assert(d.name === "Super Admin", "The Super Admin role cannot be renamed.");
        assert(ALL_PERMISSIONS.every((p) => perms.includes(p)), "The Super Admin role must keep every permission.");
      }
      const r = await tx.role.update({ where: { id }, data: { name: d.name, description: d.description ?? null, permissions: perms } });
      // Permissions are read on each request, so no session reset is needed.
      const added = perms.filter((p) => !before.permissions.includes(p));
      const removed = before.permissions.filter((p) => !perms.includes(p));
      await audit(tx, { userId: actorId, action: "role.update", entityType: "Role", entityId: id, before: { permissions: before.permissions }, after: { permissions: perms }, summary: `Updated role ${r.name}${added.length ? ` +${added.length}` : ""}${removed.length ? ` −${removed.length}` : ""}` });
      return r;
    }
    const r = await tx.role.create({ data: { name: d.name, description: d.description ?? null, permissions: perms } });
    await audit(tx, { userId: actorId, action: "role.create", entityType: "Role", entityId: r.id, summary: `Created role ${r.name}` });
    return r;
  });
}

export async function deleteRole(id: string, actorId: string) {
  return db.$transaction(async (tx) => {
    const r = await tx.role.findUniqueOrThrow({ where: { id }, include: { _count: { select: { users: true } } } });
    assert(!r.isSystem && r.name !== "Super Admin", "System roles cannot be deleted.");
    assert(r._count.users === 0, `${r._count.users} user(s) still have this role. Reassign them first.`);
    await tx.role.delete({ where: { id } });
    await audit(tx, { userId: actorId, action: "role.delete", entityType: "Role", entityId: id, summary: `Deleted role ${r.name}` });
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const bool = z.preprocess((v) => v === true || v === "true" || v === "on" || v === 1, z.boolean());
const num = (min: number, max: number) => z.coerce.number().min(min).max(max);

const SECTION_SCHEMAS = {
  company: z.object({ name: z.string().trim().min(2), legalName: z.string().trim(), gstin: z.string().trim().toUpperCase(), address: z.string().trim(), phone: z.string().trim(), email: z.string().trim(), stateCode: z.string().trim().regex(/^\d{2}$/, "State code must be 2 digits") }).partial(),
  dispatch: z.object({ requireEwayBill: bool }).partial(),
  ewaybill: z.object({ weightTolerancePct: num(0, 20), thicknessTolMm: num(0, 1), widthTolMm: num(0, 50), requireGstinMatch: bool, blockOnMismatch: bool, llmExtraction: bool, ocrEnabled: bool }).partial(),
  processing: z.object({ lossTolerancePct: num(0, 20) }).partial(),
  adjustments: z.object({ requireApproval: bool }).partial(),
  alerts: z.object({ agingBucketsDays: z.array(z.coerce.number().int().positive()).min(1).max(8), criticalPctOfMin: num(0, 100) }).partial(),
  documents: z.object({ maxSizeMb: num(1, 100), docTypes: z.array(z.string().trim().toUpperCase().regex(/^[A-Z_]+$/)).min(1) }).partial(),
} satisfies Record<keyof AppSettings, z.ZodTypeAny>;

export async function updateSettings<K extends keyof AppSettings>(section: K, input: unknown, actorId: string) {
  const schema = SECTION_SCHEMAS[section];
  assert(schema, "Unknown settings section.");
  const value = schema.parse(input) as Partial<AppSettings[K]>;
  const gst = section === "company" ? (value as unknown as Partial<AppSettings["company"]>).gstin : undefined;
  if (gst) {
    const { isValidGstin } = await import("../ewaybill/parse");
    assert(isValidGstin(gst), "Company GSTIN is not valid.");
  }
  const before = (await getSettings())[section];
  await db.$transaction(async (tx) => {
    await saveSettingsSection(tx, section, value);
    await audit(tx, { userId: actorId, action: "settings.update", entityType: "Setting", entityId: section, before, after: value, summary: `Updated ${section} settings` });
  });
}

const schemeSchema = z.object({
  prefix: z.string().trim().min(1).max(20).regex(/^[A-Za-z0-9\-/{}_]+$/, "Prefix may contain letters, digits, -, /, _ and {WH}"),
  padding: z.coerce.number().int().min(2).max(10),
  yearly: bool.optional(),
});

export async function updateNumbering(kind: string, input: unknown, actorId: string) {
  if (!DEFAULT_NUMBERING[kind]) throw new AppError("Unknown document type.", "VALIDATION");
  const v = schemeSchema.parse(input);
  await db.$transaction(async (tx) => {
    const current = await getNumberingSchemes(tx);
    const row = await tx.setting.findUnique({ where: { key: "numbering" } });
    const custom = ((row?.value ?? {}) as Record<string, Partial<NumberingScheme>>);
    custom[kind] = { prefix: v.prefix, padding: v.padding, yearly: v.yearly ?? false };
    await tx.setting.upsert({ where: { key: "numbering" }, create: { key: "numbering", value: custom }, update: { value: custom } });
    await audit(tx, { userId: actorId, action: "settings.numbering", entityType: "Setting", entityId: "numbering", before: current[kind], after: custom[kind], summary: `Changed ${kind} numbering to ${v.prefix}…` });
  });
}
