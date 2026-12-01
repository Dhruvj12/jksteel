"use client";

import { useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Field, inputClass } from "@/components/ui";
import { useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { cn } from "@/lib/utils";
import { saveEwbFieldsAction } from "../../actions";

const FIELDS: { k: string; label: string; type?: string; span?: boolean }[] = [
  { k: "ewbNo", label: "E-Way Bill no. (12 digits)" }, { k: "ewbDate", label: "Generated on", type: "date" }, { k: "validUntil", label: "Valid until", type: "datetime-local" },
  { k: "fromGstin", label: "From GSTIN (supplier)" }, { k: "fromName", label: "From name" },
  { k: "toGstin", label: "To GSTIN (recipient)" }, { k: "toName", label: "To name" },
  { k: "invoiceNo", label: "Invoice no." }, { k: "invoiceDate", label: "Invoice date", type: "date" }, { k: "challanNo", label: "Challan no." },
  { k: "vehicleNo", label: "Vehicle no." }, { k: "transporterName", label: "Transporter" }, { k: "transporterId", label: "Transporter ID" },
  { k: "totalQuantity", label: "Total quantity", type: "number" }, { k: "quantityUnit", label: "Unit (KGS, MTS…)" }, { k: "totalValue", label: "Total value ₹", type: "number" },
];

/** The details read from the document, editable. Fields the reader was unsure about are flagged in amber. */
export function EwbFields({ id, initial, confidence, readOnly }: { id: string; initial: Record<string, string>; confidence: Record<string, number>; readOnly: boolean }) {
  const [v, setV] = useState(initial);
  const a = useAction();
  const changed = FIELDS.some((f) => (v[f.k] ?? "") !== (initial[f.k] ?? ""));
  return (
    <form onSubmit={(e) => { e.preventDefault(); a.exec(() => saveEwbFieldsAction(id, v)); }}>
      <div className="grid grid-cols-1 gap-x-4 gap-y-3.5 sm:grid-cols-2">
        {FIELDS.map((f) => {
          const c = confidence[f.k];
          const unsure = c !== undefined && c < 0.6 && !readOnly;
          return (
            <Field key={f.k} error={a.fieldErrors[f.k]}
              label={<span className="flex items-center gap-1.5">{f.label}{unsure && <span className="inline-flex items-center gap-1 rounded-full bg-warn-soft px-1.5 text-[10.5px] font-bold text-warn"><AlertTriangle className="h-3 w-3" /> check</span>}{c === 1 && <span className="rounded-full bg-ok-soft px-1.5 text-[10.5px] font-bold text-ok">verified</span>}</span>}>
              <input type={f.type ?? "text"} step="any" value={v[f.k] ?? ""} disabled={readOnly} onChange={(e) => setV({ ...v, [f.k]: e.target.value })}
                className={cn(inputClass, unsure && "!border-warn/60 bg-warn-soft/30", f.k === "ewbNo" && "num font-bold tracking-wider")} />
            </Field>
          );
        })}
      </div>
      {!readOnly && (
        <div className="mt-5 flex items-center justify-between gap-3">
          <FormError error={a.error} />
          <span className="text-[12.5px] text-muted">{changed ? "Unsaved changes" : "Correct anything misread, then save"}</span>
          <SubmitButton pending={a.pending} done={a.done} disabled={!changed} disabledReason="Nothing has been changed">Save &amp; re-check</SubmitButton>
        </div>
      )}
    </form>
  );
}
