export class AppError extends Error {
  constructor(
    message: string,
    public code: string = "APP_ERROR",
    public details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class PermissionError extends AppError {
  constructor(permission: string) {
    super(`You do not have permission to perform this action (${permission}).`, "FORBIDDEN");
  }
}

export function assert(cond: unknown, message: string, code = "VALIDATION"): asserts cond {
  if (!cond) throw new AppError(message, code);
}

/** Translate low-level database errors into user-meaningful messages. */
export function friendlyError(e: unknown): string {
  if (e instanceof AppError) return e.message;
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("coil_reserved_le_current")) return "Not enough unreserved stock on this coil: the reservation would exceed its physical weight.";
  if (msg.includes("coil_current_weight_nonneg")) return "This operation would make a coil weight negative.";
  if (msg.includes("ewaybill_confirmed_unique")) return "This E-Way Bill number has already been confirmed against a dispatch.";
  if (msg.includes("reservation_one_active_per_coil_order")) return "This coil already has an active reservation for this sales order. Modify it instead.";
  if (msg.includes("Unique constraint")) {
    const field = msg.match(/fields?: \(`?([^`)]+)`?\)/)?.[1];
    return `A record with the same ${field ? field.replace(/([A-Z])/g, " $1").toLowerCase() : "unique value"} already exists. Use a different value, or open the existing record instead.`;
  }
  if (msg.includes("append-only")) return "History records cannot be modified. Record a correction or adjustment instead.";
  if (msg.includes("Record to update not found") || msg.includes("No record was found") || msg.includes("No ") && msg.includes(" found")) return "This record no longer exists or was changed by someone else. Reload the page and try again.";
  if (msg.includes("Foreign key constraint")) return "This record is still referenced by other records (orders, coils or documents), so it cannot be removed. Deactivate it instead.";
  if (msg.includes("could not serialize") || msg.includes("deadlock") || msg.includes("write conflict")) return "Someone else updated the same stock at the same moment. Nothing was saved. Try again; it usually works on the second attempt.";
  if (msg.includes("Can't reach database") || msg.includes("ECONNREFUSED") || msg.includes("connection")) return "The database is not reachable right now. Nothing was saved. Wait a moment and try again; if it persists, ask the administrator to check the server.";
  console.error(e);
  return `Something unexpected went wrong and nothing was saved. Try again; if it keeps happening, tell the administrator the time it happened (${new Date().toLocaleTimeString("en-IN")}).`;
}
