import { execSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

// Applies migrations to the dedicated test database before the suite runs.
export default function setup() {
  const env = Object.fromEntries(
    fs.readFileSync(path.resolve(__dirname, "..", ".env"), "utf8").split(/\r?\n/)
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
  );
  if (!env.TEST_DATABASE_URL?.includes("jksteel_test")) throw new Error("TEST_DATABASE_URL must point at the jksteel_test database");
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: env.TEST_DATABASE_URL } });
}
