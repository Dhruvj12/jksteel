"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2, CheckCircle2 } from "lucide-react";
import { buttonClass, inputClass, Notice } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { cn } from "@/lib/utils";
import { completeJobAction } from "../../actions";

type Input = { coilId: string; coilNo: string; plannedKg: number; widthMm: number | null; thicknessMm: number | null };
type Out = { parentCoilId: string; widthMm: string; lengthMm: string; thicknessMm: string; pieces: string; weightKg: string; locationId: string; isResidual: boolean };
type Scrap = { scrapType: string; weightKg: string };

const n = (s: string) => Number(s) || 0;
const fmt = (x: number) => `${x.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg`;

/** Record what came out of the line. A live mass balance shows consumed = outputs + scrap + loss. */
export function CompleteJob({ jobId, inputs, locations, tolerancePct, processType }: { jobId: string; inputs: Input[]; locations: { value: string; label: string }[]; tolerancePct: number; processType: string }) {
  const [open, setOpen] = useState(false);
  const [consumed, setConsumed] = useState<Record<string, string>>(Object.fromEntries(inputs.map((i) => [i.coilId, String(i.plannedKg)])));
  const blank = (): Out => ({ parentCoilId: inputs[0]?.coilId ?? "", widthMm: "", lengthMm: "", thicknessMm: "", pieces: "", weightKg: "", locationId: "", isResidual: false });
  const [outs, setOuts] = useState<Out[]>([blank(), blank()]);
  const [scrap, setScrap] = useState<Scrap[]>([{ scrapType: "EDGE_TRIM", weightKg: "" }]);
  const [override, setOverride] = useState(false);
  const a = useAction();

  const bal = useMemo(() => {
    const c = Object.values(consumed).reduce((s, x) => s + n(x), 0);
    const o = outs.reduce((s, x) => s + n(x.weightKg), 0);
    const sc = scrap.reduce((s, x) => s + n(x.weightKg), 0);
    const loss = c - o - sc;
    return { c, o, sc, loss, pct: c ? (loss / c) * 100 : 0 };
  }, [consumed, outs, scrap]);
  const over = bal.loss < -0.0005;
  const highLoss = !over && bal.pct > tolerancePct;
  const setOut = (i: number, p: Partial<Out>) => setOuts(outs.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const submit = () => a.exec(() => completeJobAction(jobId, {
    inputs: inputs.map((i) => ({ coilId: i.coilId, consumedWeightKg: consumed[i.coilId] || 0 })),
    outputs: outs.filter((o) => n(o.weightKg) > 0).map((o) => ({ ...o, isResidual: o.isResidual })),
    scrap: scrap.filter((x) => n(x.weightKg) > 0),
    overrideLossTolerance: override,
  }), { success: () => setOpen(false) });

  const disabledReason = over ? "Outputs and scrap weigh more than what was consumed" : highLoss && !override ? `Loss is above ${tolerancePct}%: record it as scrap or tick the override` : !outs.some((o) => n(o.weightKg) > 0) ? "Enter at least one output coil weight" : undefined;
  const cell = cn(inputClass, "h-9 text-[13px]");
  return (
    <>
      <button type="button" className={buttonClass("primary")} onClick={() => setOpen(true)}><CheckCircle2 className="h-4 w-4" /> Complete job</button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} size="xl" title="Complete processing job" description="Weigh what came off the line. Each output becomes a new coil linked to its parent."
        footer={<>
          <button type="button" className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          <SubmitButton type="button" pending={a.pending} done={a.done} disabled={!!disabledReason} disabledReason={disabledReason} onClick={submit}>Complete &amp; create coils</SubmitButton>
        </>}>
        <div className="space-y-6">
          <section>
            <h4 className="eyebrow mb-2">1 · Consumed from parent coils</h4>
            <div className="grid gap-2 sm:grid-cols-2">
              {inputs.map((i) => (
                <label key={i.coilId} className="flex items-center gap-3 rounded-[var(--radius-control)] border-2 border-line px-3 py-2">
                  <span className="min-w-0 flex-1"><span className="num font-bold">{i.coilNo}</span><span className="block text-[12px] text-muted">planned {fmt(i.plannedKg)}</span></span>
                  <input type="number" step="any" value={consumed[i.coilId]} onChange={(e) => setConsumed({ ...consumed, [i.coilId]: e.target.value })} className={cn(cell, "num w-36 text-right")} aria-label={`Consumed from ${i.coilNo}`} />
                  <span className="text-[12px] font-bold">kg</span>
                </label>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between"><h4 className="eyebrow">2 · Output coils / bundles</h4>
              <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setOuts([...outs, blank()])}><Plus className="h-4 w-4" /> Add output</button></div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px]">
                <thead className="text-left text-[11px] font-bold uppercase tracking-[0.08em]"><tr>
                  {inputs.length > 1 && <th className="px-1 py-2">From</th>}<th className="px-1 py-2">Width mm</th>{processType === "CUT_TO_LENGTH" && <th className="px-1">Length mm</th>}<th className="px-1">Thk mm</th><th className="px-1">Pieces</th><th className="px-1">Weight kg *</th><th className="px-1">Location</th><th className="px-1">Residual</th><th />
                </tr></thead>
                <tbody>{outs.map((o, i) => (
                  <tr key={i}>
                    {inputs.length > 1 && <td className="p-1"><select value={o.parentCoilId} onChange={(e) => setOut(i, { parentCoilId: e.target.value })} className={cell}>{inputs.map((x) => <option key={x.coilId} value={x.coilId}>{x.coilNo}</option>)}</select></td>}
                    <td className="p-1"><input type="number" step="any" value={o.widthMm} placeholder={String(inputs[0]?.widthMm ?? "")} onChange={(e) => setOut(i, { widthMm: e.target.value })} className={cell} /></td>
                    {processType === "CUT_TO_LENGTH" && <td className="p-1"><input type="number" step="any" value={o.lengthMm} onChange={(e) => setOut(i, { lengthMm: e.target.value })} className={cell} /></td>}
                    <td className="p-1"><input type="number" step="any" value={o.thicknessMm} placeholder={String(inputs[0]?.thicknessMm ?? "")} onChange={(e) => setOut(i, { thicknessMm: e.target.value })} className={cell} /></td>
                    <td className="p-1"><input type="number" value={o.pieces} onChange={(e) => setOut(i, { pieces: e.target.value })} className={cn(cell, "w-20")} /></td>
                    <td className="p-1"><input type="number" step="any" value={o.weightKg} onChange={(e) => setOut(i, { weightKg: e.target.value })} className={cn(cell, "num font-bold")} /></td>
                    <td className="p-1"><select value={o.locationId} onChange={(e) => setOut(i, { locationId: e.target.value })} className={cell}><option value="">—</option>{locations.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select></td>
                    <td className="p-1 text-center"><input type="checkbox" checked={o.isResidual} onChange={(e) => setOut(i, { isResidual: e.target.checked })} title="Leftover piece of the parent" /></td>
                    <td className="p-1"><button type="button" onClick={() => setOuts(outs.filter((_, k) => k !== i))} disabled={outs.length <= 1} className="rounded-lg p-2 text-muted hover:bg-bad-soft hover:text-bad disabled:opacity-30" aria-label="Remove output"><Trash2 className="h-4 w-4" /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between"><h4 className="eyebrow">3 · Scrap</h4>
              <button type="button" className={buttonClass("ghost", "sm")} onClick={() => setScrap([...scrap, { scrapType: "END_CUT", weightKg: "" }])}><Plus className="h-4 w-4" /> Add scrap</button></div>
            <div className="flex flex-wrap gap-2">
              {scrap.map((x, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <select value={x.scrapType} onChange={(e) => setScrap(scrap.map((y, k) => (k === i ? { ...y, scrapType: e.target.value } : y)))} className={cn(cell, "w-36")}>
                    <option value="EDGE_TRIM">Edge trim</option><option value="END_CUT">End cut</option><option value="DAMAGE">Damage</option><option value="OTHER">Other</option>
                  </select>
                  <input type="number" step="any" placeholder="kg" value={x.weightKg} onChange={(e) => setScrap(scrap.map((y, k) => (k === i ? { ...y, weightKg: e.target.value } : y)))} className={cn(cell, "w-28")} />
                </div>
              ))}
            </div>
          </section>

          <section className={cn("grid grid-cols-2 gap-3 rounded-[var(--radius-card)] border-2 p-4 sm:grid-cols-4", over ? "border-bad bg-bad-soft/40" : highLoss ? "border-warn bg-warn-soft/40" : "border-accent-soft bg-accent-tint")}>
            {[["Consumed", bal.c], ["Outputs", bal.o], ["Scrap", bal.sc], ["Unaccounted loss", bal.loss]].map(([l, v]) => (
              <div key={l as string}><div className="text-[11px] font-bold uppercase tracking-[0.08em]">{l}</div><div className="num mt-1 text-[18px] font-extrabold">{fmt(v as number)}</div></div>
            ))}
            <div className="col-span-2 text-[13px] font-semibold sm:col-span-4">
              {over ? "Outputs and scrap weigh more than what was consumed. Check the weights." : `Loss ${bal.pct.toFixed(2)}% (allowed up to ${tolerancePct}%).`}
            </div>
          </section>
          {highLoss && <label className="flex items-center gap-2 text-[13px] font-semibold"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} /> I have checked the weights; accept a loss above the {tolerancePct}% tolerance</label>}
          {inputs.some((i) => n(consumed[i.coilId]) < i.plannedKg) && <Notice tone="info">Any weight not consumed stays on the parent coil as remaining stock.</Notice>}
          <FormError error={a.error} />
        </div>
      </Modal>
    </>
  );
}
