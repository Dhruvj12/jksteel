"use client";

import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { inspectReturnAction } from "../../actions";

type Item = { id: string; coilNo: string; weightKg: number };
type Cond = "GOOD" | "DAMAGED" | "REJECTED";

/** Record the inspection result for every returned coil: good goes back to sellable stock. */
export function InspectReturn({ returnId, items }: { returnId: string; items: Item[] }) {
  const [open, setOpen] = useState(false);
  const [d, setD] = useState<Record<string, { condition: Cond | ""; note: string }>>(Object.fromEntries(items.map((i) => [i.id, { condition: "", note: "" }])));
  const a = useAction();
  const missing = items.filter((i) => !d[i.id].condition).length;
  return (
    <>
      <button type="button" className={buttonClass("primary")} onClick={() => setOpen(true)}><ClipboardCheck className="h-4 w-4" /> Record inspection</button>
      <Modal open={open} onClose={() => setOpen(false)} size="lg" title="Inspect returned coils" description="Good: back to available stock. Damaged: held as damaged. Rejected: quarantined."
        footer={<>
          <button type="button" className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          <SubmitButton type="button" pending={a.pending} done={a.done} disabled={missing > 0} disabledReason={`Choose a result for ${missing} more coil(s)`}
            onClick={() => a.exec(() => inspectReturnAction(returnId, items.map((i) => ({ itemId: i.id, condition: d[i.id].condition as Cond, note: d[i.id].note || undefined }))), { success: () => setOpen(false) })}>Save inspection</SubmitButton>
        </>}>
        <div className="space-y-3">
          {items.map((i) => (
            <div key={i.id} className="grid grid-cols-1 items-center gap-2 rounded-[var(--radius-control)] border-2 border-line p-3 sm:grid-cols-[1fr_auto_1.2fr]">
              <div><div className="num font-bold">{i.coilNo}</div><div className="text-[12px] text-muted">{i.weightKg.toLocaleString("en-IN")} kg returned</div></div>
              <div className="flex gap-1.5" role="radiogroup" aria-label={`Result for ${i.coilNo}`}>
                {(["GOOD", "DAMAGED", "REJECTED"] as Cond[]).map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={d[i.id].condition === c} onClick={() => setD({ ...d, [i.id]: { ...d[i.id], condition: c } })}
                    className={`rounded-lg border-2 px-3 py-1.5 text-[12.5px] font-bold transition-colors ${d[i.id].condition === c ? (c === "GOOD" ? "border-ok bg-ok-soft text-ok" : c === "DAMAGED" ? "border-warn bg-warn-soft text-warn" : "border-bad bg-bad-soft text-bad") : "border-line hover:border-accent-soft"}`}>
                    {c.charAt(0) + c.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
              <input value={d[i.id].note} onChange={(e) => setD({ ...d, [i.id]: { ...d[i.id], note: e.target.value } })} placeholder="Note (optional)" className={inputClass} />
            </div>
          ))}
          <FormError error={a.error} />
        </div>
      </Modal>
    </>
  );
}
