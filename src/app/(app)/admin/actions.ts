"use server";

import { run } from "@/server/action";
import { createUser, updateUser, resetUserPassword, unlockUser, signOutEverywhere, saveRole, deleteRole, updateSettings, updateNumbering } from "@/server/services/admin";
import type { AppSettings } from "@/server/services/settings";

const RV = ["/admin", "/"];

export async function createUserAction(data: unknown) {
  return run("admin.users", (u) => createUser(data, u.id), { message: "User created", revalidate: RV });
}
export async function updateUserAction(id: string, data: unknown) {
  return run("admin.users", (u) => updateUser(id, data, u.id), { message: "User updated", revalidate: RV });
}
export async function resetPasswordAction(id: string) {
  return run("admin.users", (u) => resetUserPassword(id, u.id), { message: "Temporary password created", revalidate: RV });
}
export async function unlockUserAction(id: string) {
  return run("admin.users", (u) => unlockUser(id, u.id), { message: "Account unlocked", revalidate: RV });
}
export async function signOutUserAction(id: string) {
  return run("admin.users", (u) => signOutEverywhere(id, u.id), { message: "Signed out on all devices", revalidate: RV });
}
export async function saveRoleAction(data: unknown, id?: string) {
  return run("admin.roles", async (u) => ({ id: (await saveRole(data, u.id, id)).id }), { message: id ? "Role updated" : "Role created", revalidate: RV });
}
export async function deleteRoleAction(id: string) {
  return run("admin.roles", (u) => deleteRole(id, u.id), { message: "Role deleted", revalidate: RV });
}
export async function saveSettingsAction(section: keyof AppSettings, data: unknown) {
  return run("admin.settings", (u) => updateSettings(section, data, u.id), { message: "Settings saved", revalidate: ["/admin", "/", "/operations", "/inventory"] });
}
export async function saveNumberingAction(kind: string, data: unknown) {
  return run("admin.settings", (u) => updateNumbering(kind, data, u.id), { message: "Numbering updated", revalidate: RV });
}
