import "server-only";
import { revalidatePath } from "next/cache";
import { ZodError } from "zod";
import { authorize, type CurrentUser } from "@/lib/auth";
import { friendlyError } from "./errors";
import { plain } from "@/lib/utils";

/** "items.0.actualWeightKg" → "Line 1 › Actual weight (kg)" */
function humanPath(path: PropertyKey[]): string {
  const NAMES: Record<string, string> = {
    actualWeightKg: "Actual weight (kg)", plannedWeightKg: "Planned weight (kg)", orderedWeightKg: "Ordered weight (kg)", weightKg: "Weight (kg)",
    invoiceWeightKg: "Invoice weight (kg)", newWeightKg: "New weight (kg)", consumedWeightKg: "Consumed weight (kg)", thicknessMm: "Thickness (mm)",
    widthMm: "Width (mm)", lengthMm: "Length (mm)", costPerKg: "Cost per kg", ratePerKg: "Rate per kg", productId: "Product", coilId: "Coil",
    customerId: "Customer", supplierId: "Supplier", warehouseId: "Warehouse", locationId: "Location", reasonNote: "Reason", gstin: "GSTIN",
    ewbNo: "E-Way Bill number", roleId: "Role", hsnCode: "HSN code", categoryId: "Category",
  };
  const LISTS: Record<string, string> = { items: "Line", inputs: "Input coil", outputs: "Output", scrap: "Scrap row", plan: "Plan row" };
  const out: string[] = [];
  for (let i = 0; i < path.length; i++) {
    const k = String(path[i]);
    if (LISTS[k] && typeof path[i + 1] === "number") { out.push(`${LISTS[k]} ${Number(path[i + 1]) + 1}`); i++; continue; }
    out.push(NAMES[k] ?? k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()));
  }
  return out.join(" › ");
}

/** Replaces zod's technical defaults with messages that say what to do. */
function humanMessage(m: string): string {
  if (/^Required$/i.test(m)) return "This field is required.";
  if (/Expected number, received nan/i.test(m)) return "Enter a number (digits only, e.g. 1250.5).";
  if (/Invalid date/i.test(m)) return "Enter a valid date.";
  const ge = m.match(/Number must be greater than or equal to (\S+)/);
  if (ge) return `Enter ${ge[1]} or more.`;
  const gt = m.match(/Number must be greater than (\S+)/);
  if (gt) return `Enter a value greater than ${gt[1]}.`;
  const min = m.match(/Array must contain at least (\d+)/);
  if (min) return `Add at least ${min[1]} line${min[1] === "1" ? "" : "s"}.`;
  return m;
}

export type ActionResult<T = unknown> = { ok: true; data?: T; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Wraps a server action: checks permission(s) server-side, runs it, converts errors into
 * user-friendly messages and revalidates the affected routes.
 */
export async function run<T>(
  perm: string | string[] | null,
  fn: (user: CurrentUser) => Promise<T>,
  opts: { revalidate?: string[]; message?: string } = {},
): Promise<ActionResult<T>> {
  try {
    const user = await authorize(perm ?? undefined);
    const data = await fn(user);
    for (const p of opts.revalidate ?? ["/", "/inventory"]) revalidatePath(p, "layout");
    return { ok: true, data: plain(data) as T, message: opts.message };
  } catch (e) {
    if (e instanceof ZodError) {
      const fieldErrors: Record<string, string> = {};
      for (const i of e.issues) fieldErrors[i.path.join(".")] = humanMessage(i.message);
      const first = e.issues[0];
      const more = e.issues.length > 1 ? ` (and ${e.issues.length - 1} more field${e.issues.length > 2 ? "s" : ""} to fix)` : "";
      return { ok: false, error: first ? `${first.path.length ? `${humanPath(first.path)}: ` : ""}${humanMessage(first.message)}${more}` : "Some fields are invalid. Check the highlighted fields.", fieldErrors };
    }
    if (e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
    return { ok: false, error: friendlyError(e) };
  }
}
