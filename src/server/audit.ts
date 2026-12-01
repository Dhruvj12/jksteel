import type { Tx } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { plain } from "@/lib/utils";

export async function audit(
  tx: Tx,
  a: {
    userId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    summary?: string;
    before?: unknown;
    after?: unknown;
  },
) {
  await tx.auditLog.create({
    data: {
      userId: a.userId ?? null,
      action: a.action,
      entityType: a.entityType,
      entityId: a.entityId ?? null,
      summary: a.summary,
      before: a.before === undefined ? undefined : (plain(a.before) as Prisma.InputJsonValue),
      after: a.after === undefined ? undefined : (plain(a.after) as Prisma.InputJsonValue),
    },
  });
}
