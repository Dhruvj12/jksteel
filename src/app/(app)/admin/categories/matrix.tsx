"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { setCategoryAttributeAction } from "../../inventory/catalog-actions";

type Cell = { enabled: boolean; scope: "PRODUCT" | "COIL"; isRequired: boolean };

/** One row per attribute: switch it on for this category, choose where it is filled in, and whether it is required. */
export function AttributeRow({ categoryId, attribute, cell }: { categoryId: string; attribute: { id: string; label: string; unit: string | null }; cell: Cell }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const save = (next: Partial<Cell>) => start(async () => {
    const r = await setCategoryAttributeAction(categoryId, attribute.id, { ...cell, ...next });
    if (r.ok) router.refresh(); else toast.error(r.error);
  });
  return (
    <tr className={cn("border-b border-line last:border-0", !cell.enabled && "text-muted")}>
      <td className="py-2.5 pl-6 pr-3">
        <label className="flex cursor-pointer items-center gap-2.5 text-[13.5px] font-semibold">
          <input type="checkbox" checked={cell.enabled} disabled={pending} onChange={(e) => save({ enabled: e.target.checked })} />
          {attribute.label}{attribute.unit && <span className="font-normal text-muted">({attribute.unit})</span>}
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />}
        </label>
      </td>
      <td className="px-3 py-2">
        <select value={cell.scope} disabled={!cell.enabled || pending} onChange={(e) => save({ scope: e.target.value as Cell["scope"] })} className="h-9 rounded-[var(--radius-control)] px-2 text-[13px]">
          <option value="PRODUCT">Once per product</option><option value="COIL">For every coil</option>
        </select>
      </td>
      <td className="px-3 py-2 pr-6">
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={cell.isRequired} disabled={!cell.enabled || pending} onChange={(e) => save({ isRequired: e.target.checked })} /> Required</label>
      </td>
    </tr>
  );
}
