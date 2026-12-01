// Smoke test: renders every page route as a signed-in user and reports failures.
//   DATABASE_URL=<test db> npx tsx scripts/smoke.ts http://localhost:3001 [email]
// Uses the TEST database user (never run against production).
import { PrismaClient } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";
import { signSession, SESSION_COOKIE } from "../src/lib/session";

for (const l of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
  const m = l.match(/^(AUTH_SECRET)="?(.*?)"?$/);
  if (m) process.env[m[1]] = m[2];
}
const base = process.argv[2] ?? "http://localhost:3001";
const email = process.argv[3] ?? "admin@jksteel.local";

function routes(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!e.isDirectory()) continue;
    const seg = e.name.startsWith("(") ? "" : `/${e.name}`;
    const full = path.join(dir, e.name);
    if (fs.existsSync(path.join(full, "page.tsx")) && !seg.includes("[")) out.push(prefix + seg || "/");
    if (!e.name.startsWith("[") && e.name !== "api") out.push(...routes(full, prefix + seg));
  }
  return out;
}

async function main() {
  const db = new PrismaClient();
  const u = await db.user.findUniqueOrThrow({ where: { email } });
  if (!process.env.DATABASE_URL?.includes("test")) throw new Error("Run against the test database only");
  await db.user.update({ where: { id: u.id }, data: { mustChangePassword: false } });
  const cookie = `${SESSION_COOKIE}=${await signSession({ uid: u.id, sv: u.sessionVersion })}`;
  const list = ["/", ...routes(path.resolve("src/app/(app)"))].filter((v, i, a) => a.indexOf(v) === i);
  // add detail pages for first records
  const coil = await db.inventoryCoil.findFirst();
  const prod = await db.product.findFirst();
  const wh = await db.warehouse.findFirst();
  if (coil) list.push(`/inventory/coils/${coil.id}`);
  if (prod) list.push(`/inventory/products/${prod.id}`, `/inventory/products/${prod.id}/edit`);
  if (wh) list.push(`/inventory/warehouses/${wh.id}`);
  // one detail (and edit) page per document type, when such records exist
  const first = async (rows: Promise<{ id: string } | null>, paths: (id: string) => string[]) => { const r = await rows; if (r) list.push(...paths(r.id)); };
  await first(db.purchaseOrder.findFirst({ where: { status: "DRAFT" } }), (id) => [`/orders/purchase/${id}`, `/orders/purchase/${id}/edit`]);
  await first(db.purchaseOrder.findFirst({ where: { status: { not: "DRAFT" } } }), (id) => [`/orders/purchase/${id}`, `/operations/inward?po=${id}`]);
  await first(db.salesOrder.findFirst({ where: { status: { not: "DRAFT" } } }), (id) => [`/orders/sales/${id}`, `/operations/dispatches/new?so=${id}`]);
  await first(db.salesOrder.findFirst({ where: { status: "DRAFT" } }), (id) => [`/orders/sales/${id}`, `/orders/sales/${id}/edit`]);
  await first(db.gRN.findFirst({ where: { status: "CONFIRMED" } }), (id) => [`/operations/grn/${id}`, `/inventory/labels?grn=${id}`]);
  await first(db.gRN.findFirst({ where: { status: "DRAFT" } }), (id) => [`/operations/grn/${id}`, `/operations/grn/${id}/edit`]);
  await first(db.dispatch.findFirst({ where: { status: "CONFIRMED" } }), (id) => [`/operations/dispatches/${id}`]);
  await first(db.dispatch.findFirst({ where: { status: { in: ["DRAFT", "READY"] } } }), (id) => [`/operations/dispatches/${id}`]);
  await first(db.eWayBill.findFirst(), (id) => [`/operations/eway-bills/${id}`]);
  await first(db.processingJob.findFirst(), (id) => [`/operations/processing/${id}`, `/inventory/labels?job=${id}`]);
  await first(db.stockTransfer.findFirst(), (id) => [`/operations/transfers/${id}`]);
  await first(db.return.findFirst(), (id) => [`/operations/returns/${id}`]);
  await first(db.customer.findFirst(), (id) => [`/company/customers/${id}`]);
  await first(db.supplier.findFirst(), (id) => [`/company/suppliers/${id}`]);
  list.push("/operations/returns/new?type=supplier", "/operations/inward?type=OPENING_STOCK", "/inventory/coils?tmin=0.5&grade=DX51D", "/orders/pending?show=unreserved", "/reports/movement?from=2026-01-01");
  const extra = process.env.SMOKE_EXTRA?.split(",") ?? [];
  list.push(...extra);
  let bad = 0;
  for (const r of list) {
    const t = Date.now();
    const res = await fetch(base + r, { headers: { cookie }, redirect: "manual" });
    const body = res.status === 200 ? await res.text() : "";
    const err = /Application error|Unhandled Runtime Error|"digest"|NEXT_NOT_FOUND/.test(body) && /Error/.test(body);
    const ok = res.status === 200 && !err;
    if (!ok) bad++;
    console.log(`${ok ? "OK " : "BAD"} ${res.status} ${String(Date.now() - t).padStart(5)}ms ${r}`);
  }
  await db.$disconnect();
  console.log(bad ? `${bad} route(s) failed` : "All routes rendered");
  process.exit(bad ? 1 : 0);
}
main();
