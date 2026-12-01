"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { login, logout, getCurrentUser, hashPassword, validatePasswordStrength } from "@/lib/auth";
import { SESSION_COOKIE, SESSION_TTL_SECONDS, signSession } from "@/lib/session";

export async function loginAction(_: unknown, form: FormData): Promise<{ error?: string }> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password." };
  const r = await login(email, password);
  if (!r.ok) return { error: r.error };
  const next = String(form.get("next") ?? "/");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}

export async function logoutAction() {
  const u = await getCurrentUser();
  if (u) await db.auditLog.create({ data: { userId: u.id, action: "auth.logout", entityType: "User", entityId: u.id, summary: "Signed out" } });
  await logout();
  redirect("/login");
}

export async function changePasswordAction(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const me = await getCurrentUser();
  if (!me) return { error: "Session expired." };
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  const confirm = String(form.get("confirm") ?? "");
  const u = await db.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await bcrypt.compare(current, u.passwordHash))) return { error: "Current password is incorrect." };
  if (next !== confirm) return { error: "New passwords do not match." };
  const weak = validatePasswordStrength(next);
  if (weak) return { error: weak };
  if (next === current) return { error: "Choose a different password." };
  const updated = await db.user.update({ where: { id: u.id }, data: { passwordHash: await hashPassword(next), mustChangePassword: false, sessionVersion: { increment: 1 } } });
  await db.auditLog.create({ data: { userId: u.id, action: "auth.password_change", entityType: "User", entityId: u.id, summary: "Changed password" } });
  // re-issue session for the new session version (other sessions are invalidated)
  const jar = await cookies();
  jar.set(SESSION_COOKIE, await signSession({ uid: u.id, sv: updated.sessionVersion }), { httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL_SECONDS });
  return { ok: true };
}
