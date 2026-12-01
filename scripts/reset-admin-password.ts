// Emergency administrator password reset (run on the server):
//   npx tsx scripts/reset-admin-password.ts [email]
// Generates a new random password, writes it to data/initial-admin-password.txt,
// forces a change at next sign-in and signs out all existing sessions of that user.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const db = new PrismaClient();

async function main() {
  const email = (process.argv[2] || "admin@jksteel.local").toLowerCase();
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No user with email ${email}`);
  const password = `Jk-${crypto.randomBytes(6).toString("base64url")}9`;
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true, failedLogins: 0, lockedUntil: null, isActive: true, sessionVersion: { increment: 1 } },
  });
  await db.auditLog.create({ data: { userId: null, action: "auth.password_reset", entityType: "User", entityId: user.id, summary: `Password reset from server console for ${email}` } });
  const file = path.resolve("data", "initial-admin-password.txt");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `Administrator login\nEmail: ${email}\nPassword: ${password}\n\nYou will be asked to change it at sign-in. Delete this file afterwards.\n`);
  console.log(`Password reset for ${email}. New password written to data/initial-admin-password.txt`);
}

main().finally(() => db.$disconnect());
