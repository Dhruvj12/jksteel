"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { ConfirmAction, Modal, useAction, SubmitButton, FormError } from "@/components/client/dialogs";
import { buttonClass, inputClass, Field } from "@/components/ui";
import { releaseReservationAction, modifyReservationAction } from "../actions";

export function ReservationRowActions({ id, weightKg }: { id: string; weightKg: number }) {
  const [open, setOpen] = useState(false);
  const [w, setW] = useState(String(weightKg));
  const a = useAction();
  return (
    <span className="flex items-center gap-1">
      <button type="button" onClick={() => setOpen(true)} className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted hover:bg-hover hover:text-ink active:scale-[0.94]" title="Modify reserved weight" aria-label="Modify reserved weight"><Pencil className="h-3.5 w-3.5" /></button>
      <ConfirmAction size="sm" variant="ghost" label="Release" title="Release reservation" description="The weight becomes available for other orders." reason={{ label: "Reason" }} action={(r) => releaseReservationAction(id, r)} />
      <Modal open={open} onClose={() => setOpen(false)} title="Modify reservation" size="sm"
        footer={<><button className={buttonClass("secondary")} onClick={() => setOpen(false)}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => modifyReservationAction(id, Number(w)), { success: () => setOpen(false) })}>Save</SubmitButton></>}>
        <Field label="Reserved weight (kg)" error={a.fieldErrors.weightKg} hint="To free all of it, use Release instead"><input type="number" step="any" value={w} onChange={(e) => setW(e.target.value)} className={inputClass} /></Field>
        <div className="mt-3"><FormError error={a.error} /></div>
      </Modal>
    </span>
  );
}
