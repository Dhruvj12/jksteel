import { defineConfig } from "vitest/config";
import path from "node:path";
import fs from "node:fs";

// Tests run against the separate jksteel_test database (real PostgreSQL).
const env = Object.fromEntries(
  fs.readFileSync(path.resolve(__dirname, ".env"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
);

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/empty.ts") } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 60000,
    hookTimeout: 120000,
    globalSetup: ["tests/global-setup.ts"],
    env: { ...env, DATABASE_URL: env.TEST_DATABASE_URL, STORAGE_DIR: "./data/test-storage" },
  },
});
