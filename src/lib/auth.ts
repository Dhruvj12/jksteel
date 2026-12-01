import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession, verifySession } from "./session";
import { PermissionError, AppError } from "@/server/errors";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  roleName: string;
  permissions: Set<string>;
  mustChangePassword: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const jar = await cookies();
  const s = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!s) return null;
  const u = await db.user.findUnique({ where: { id: s.uid }, include: { role: true } });
  if (!u || !u.isActive || u.sessionVersion !== s.sv) return null;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    roleName: u.role.name,
    permissions: new Set(u.role.permissions),
    mustChangePassword: u.mustChangePassword,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) redirect("/login");
  return u;
}

export function can(u: CurrentUser | null, perm: string): boolean {
  return !!u && u.permissions.has(perm);
}

/** For server actions / route handlers: throws instead of redirecting. */
export async function authorize(perm?: string | string[]): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u) throw new AppError("Your session has expired. Please sign in again.", "UNAUTHENTICATED");
  const perms = perm ? (Array.isArray(perm) ? perm : [perm]) : [];
  for (const p of perms) if (!u.permissions.has(p)) throw new PermissionError(p);
  return u;
}

/** For pages: redirects to an access-denied page. */
export async function requirePagePermission(perm: string): Promise<CurrentUser> {
  const u = await requireUser();
  if (!u.permissions.has(perm)) redirect(`/forbidden?p=${encodeURIComponent(perm)}`);
  return u;
}

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
const DUMMY_HASH = "$2b$12$C6UzMDM.H6dfI/f/IKcEeO7mKz4b1hX9yQ9zH0v9Qm4oQ5G1q3Fq2";

export async function login(email: string, password: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const u = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  const generic = { ok: false as const, error: "Invalid email or password." };
  if (!u || !u.isActive) {
    await bcrypt.compare(password, DUMMY_HASH).catch(() => false); // timing equalisation
    return generic;
  }
  if (u.lockedUntil && u.lockedUntil > new Date()) {
    return { ok: false, error: "Account temporarily locked after repeated failed sign-ins. Try again in 15 minutes." };
  }
  const ok = await bcrypt.compare(password, u.passwordHash);
  if (!ok) {
    const failed = u.failedLogins + 1;
    await db.user.update({
      where: { id: u.id },
      data: { failedLogins: failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
    });
    return generic;
  }
  await db.user.update({ where: { id: u.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  const token = await signSession({ uid: u.id, sv: u.sessionVersion });
  const jar = await cookies();
  const h = await headers();
  const secure = (h.get("x-forwarded-proto") ?? "").includes("https");
  jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: SESSION_TTL_SECONDS });
  await db.auditLog.create({ data: { userId: u.id, action: "auth.login", entityType: "User", entityId: u.id, summary: "Signed in" } });
  return { ok: true };
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}

export function validatePasswordStrength(pw: string): string | null {
  if (pw.length < 10) return "Password must be at least 10 characters.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return "Password must contain letters and numbers.";
  return null;
}
