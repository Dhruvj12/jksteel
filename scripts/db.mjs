// Local PostgreSQL server for J K Steel IMS (no system install required).
// Uses real PostgreSQL 17 binaries from the `embedded-postgres` package.
// Data is persisted in ./data/postgres. In production, point DATABASE_URL at a
// managed/installed PostgreSQL server instead and do not use this script.
//
//   node scripts/db.mjs start   -> initialise (first run) + start, stays in foreground
//   node scripts/db.mjs init    -> initialise + create database, then stop
import EmbeddedPostgres from "embedded-postgres";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data", "postgres");
const PORT = Number(process.env.PGPORT_LOCAL || 5433);
const USER = "jksteel";
const PASSWORD = process.env.PGPASSWORD_LOCAL || "jksteel_local";
const DBS = ["jksteel", "jksteel_test"];

const server = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: USER,
  password: PASSWORD,
  port: PORT,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
  onLog: () => {},
  onError: (e) => console.error("[postgres]", String(e).trim()),
});

async function ensureDatabases() {
  const client = new pg.Client({ host: "localhost", port: PORT, user: USER, password: PASSWORD, database: "postgres" });
  await client.connect();
  for (const db of DBS) {
    const r = await client.query("SELECT 1 FROM pg_database WHERE datname=$1", [db]);
    if (r.rowCount === 0) {
      await client.query(`CREATE DATABASE "${db}" ENCODING 'UTF8' TEMPLATE template0`);
      console.log(`Created database ${db}`);
    }
  }
  await client.end();
}

async function main() {
  const cmd = process.argv[2] || "start";
  const fresh = !fs.existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) {
    fs.mkdirSync(path.dirname(dataDir), { recursive: true });
    console.log("Initialising new PostgreSQL cluster in", dataDir);
    await server.initialise();
  }
  await server.start();
  await ensureDatabases();
  console.log(`PostgreSQL running on localhost:${PORT} (user ${USER}).`);
  if (cmd === "init") {
    await server.stop();
    return;
  }
  console.log("Press Ctrl+C to stop the database.");
  const stop = async () => {
    console.log("\nStopping PostgreSQL...");
    await server.stop();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
