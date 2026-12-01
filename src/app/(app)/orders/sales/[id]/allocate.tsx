"use client";

import { useState } from "react";
import { Bookmark } from "lucide-react";
import { buttonClass, inputClass, Field, Notice } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { Combobox, type Option } from "@/components/client/controls";
import { reserveAction } from "../../../inventory/actions";

/** Reserve a coil for one order line. Only sellable coils of the same product are suggested. */
export function AllocateLine({ soId, line, warehouseId }: { soId: string; line: { id: string; productId: string; label: string; openKg: number }; warehouseId: string | null }) {
  const [open, setOpen] = useState(false);
  const [coil, setCoil] = useState<Option | null>(null);
  const [w, setW] = useState("");
  const [allow, setAllow] = useState(false);
  const a = useAction();
  const url = `/api/lookup/coils?sellable=1&productId=${line.productId}${warehouseId ? `&warehouseId=${warehouseId}` : ""}`;
  const avail = Number(coil?.meta?.availableKg ?? 0);
  return (
    <>
      <button type="button" className={buttonClass("secondary", "sm")} onClick={() => { setOpen(true); setCoil(null); setW(""); }}><Bookmark className="h-3.5 w-3.5" /> Reserve</button>
      <Modal open={open} onClose={() => setOpen(false)} title="Reserve stock" description={line.label}
        footer={<>
          <button type="button" className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          <SubmitButton type="button" pending={a.pending} done={a.done} disabled={!coil || !Number(w)} disabledReason={!coil ? "Choose a coil first" : "Enter the weight to reserve"}
            onClick={() => a.exec(() => reserveAction({ salesOrderId: soId, salesOrderItemId: line.id, coilId: coil!.value, weightKg: w, allowSpecMismatch: allow }), { success: () => setOpen(false) })}>Reserve</SubmitButton>
        </>}>
        <div className="space-y-4">
          <Notice tone="info">Still to cover on this line: <b>{line.openKg.toLocaleString("en-IN")} kg</b>. Oldest stock is listed first.</Notice>
          <Field label="Coil" required hint="Only available coils of this product are shown">
            <Combobox value={coil?.value ?? null} onChange={(_, o) => { setCoil(o ?? null); if (o) setW(String(Math.min(Number(o.meta?.availableKg ?? 0), line.openKg) || "")); }} loadUrl={url} placeholder="Search Coil ID, grade, width…" />
          </Field>
          <Field label="Weight to reserve (kg)" required error={a.fieldErrors.weightKg} hint={coil ? `${avail.toLocaleString("en-IN")} kg free on this coil` : undefined}>
            <input type="number" step="any" value={w} onChange={(e) => setW(e.target.value)} className={inputClass} />
          </Field>
          <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} /> Allow even if the coil&apos;s size or grade differs from the order line</label>
          <FormError error={a.error} />
        </div>
      </Modal>
    </>
  );
}
