"use client";

import { useState } from "react";
import { MoreHorizontal, Pencil, MapPin, ShieldCheck, Scale, Bookmark } from "lucide-react";
import { buttonClass, inputClass, Field } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { Combobox, type Option } from "@/components/client/controls";
import { updateCoilAction, moveCoilAction, setQualityAction, requestAdjustmentAction, reserveAction } from "../../actions";

type Coil = {
  id: string; coilNo: string; status: string; qualityStatus: string; currentWeightKg: number; locationId: string | null; grade: string | null;
  thicknessMm: number | null; widthMm: number | null; lengthMm: number | null; coating: string | null; surfaceFinish: string | null;
  supplierCoilNo: string | null; heatNo: string | null; batchNo: string | null; lotNo: string | null; costPerKg: number | null; remarks: string | null;
  availableKg: number; productId: string;
};

export function CoilActions({ coil, locations, perms }: { coil: Coil; locations: Option[]; perms: { edit: boolean; adjust: boolean; reserve: boolean; cost: boolean } }) {
  const [menu, setMenu] = useState(false);
  const [dlg, setDlg] = useState<null | "edit" | "move" | "quality" | "adjust" | "reserve">(null);
  const closed = ["DISPATCHED", "CONSUMED", "ARCHIVED"].includes(coil.status);
  const st = coil.status.toLowerCase().replace(/_/g, " ");
  // Unavailable actions stay visible with the reason, instead of silently disappearing.
  type Item = { k: "edit" | "move" | "quality" | "adjust" | "reserve"; label: string; icon: typeof Pencil; why?: string | false; destructive?: boolean };
  const items = ([
    perms.reserve && { k: "reserve", label: "Reserve for sales order", icon: Bookmark, why: coil.availableKg <= 0 && (closed ? `Coil is ${st}` : coil.qualityStatus !== "OK" ? "Quality must be OK before reserving" : ["IN_PROCESSING", "IN_TRANSIT"].includes(coil.status) ? `Coil is ${st}` : "No unreserved weight left on this coil") },
    perms.edit && { k: "edit", label: "Edit details", icon: Pencil },
    perms.edit && { k: "move", label: "Move location", icon: MapPin, why: closed ? `Coil is ${st}` : coil.status === "IN_TRANSIT" && "Receive the transfer first" },
    perms.edit && { k: "quality", label: "Change quality status", icon: ShieldCheck, why: closed ? `Coil is ${st}` : ["IN_PROCESSING", "IN_TRANSIT"].includes(coil.status) && `Not while ${st}` },
    perms.adjust && { k: "adjust", label: "Request stock adjustment", icon: Scale, destructive: true, why: closed && `Coil is ${st}; adjustments apply to stock on hand` },
  ].filter(Boolean)) as Item[];
  if (!items.length) return null;
  return (
    <>
      <div className="relative">
        <button type="button" className={buttonClass("primary")} onClick={() => setMenu((m) => !m)}>Actions <MoreHorizontal className="h-4 w-4" /></button>
        {menu && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setMenu(false)} />
            <div role="menu" className="absolute right-0 z-50 mt-2 w-72 origin-top-right rounded-[14px] border-2 border-accent bg-surface p-1.5 shadow-[var(--shadow-pop)] animate-pop-in">
              {items.map((i, n) => (
                <div key={i.k}>
                  {/* Separate the stock-changing action from everyday edits */}
                  {i.destructive && n > 0 && <div className="my-1 h-px bg-line" role="separator" />}
                  <button role="menuitem" type="button" disabled={!!i.why} onClick={() => { setDlg(i.k); setMenu(false); }}
                    className="flex w-full items-start gap-2.5 rounded-[9px] px-3 py-2 text-left text-[13px] font-semibold hover:bg-hover disabled:cursor-not-allowed disabled:hover:bg-transparent">
                    <i.icon className={`mt-0.5 h-4 w-4 shrink-0 ${i.why ? "text-faint" : i.destructive ? "text-warn" : "text-accent"}`} />
                    <span className="min-w-0">
                      <span className={i.why ? "text-faint" : ""}>{i.label}</span>
                      {i.why && <span className="block text-xs font-normal text-muted">{i.why}</span>}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
      {dlg === "edit" && <EditDialog coil={coil} showCost={perms.cost} onClose={() => setDlg(null)} />}
      {dlg === "move" && <MoveDialog coil={coil} locations={locations} onClose={() => setDlg(null)} />}
      {dlg === "quality" && <QualityDialog coil={coil} onClose={() => setDlg(null)} />}
      {dlg === "adjust" && <AdjustDialog coil={coil} onClose={() => setDlg(null)} />}
      {dlg === "reserve" && <ReserveDialog coil={coil} onClose={() => setDlg(null)} />}
    </>
  );
}

function EditDialog({ coil, showCost, onClose }: { coil: Coil; showCost: boolean; onClose: () => void }) {
  const a = useAction();
  const [v, setV] = useState({ ...coil });
  const set = (k: keyof Coil) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const fields: [keyof Coil, string, string?][] = [["grade", "Grade"], ["thicknessMm", "Thickness (mm)", "number"], ["widthMm", "Width (mm)", "number"], ["lengthMm", "Length (mm)", "number"], ["coating", "Coating"], ["surfaceFinish", "Surface finish"], ["supplierCoilNo", "Supplier coil no."], ["heatNo", "Heat no."], ["batchNo", "Batch"], ["lotNo", "Lot"]];
  if (showCost) fields.push(["costPerKg", "Cost per kg (₹)", "number"]);
  return (
    <Modal open onClose={onClose} title={`Edit ${coil.coilNo}`} description="Weights cannot be edited here. Use a stock adjustment so the change is approved and audited." size="lg"
      footer={<><button className={buttonClass("secondary")} onClick={onClose}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => updateCoilAction(coil.id, v), { success: onClose })}>Save changes</SubmitButton></>}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {fields.map(([k, l, t]) => (
          <Field key={k} label={l}><input type={t ?? "text"} step="any" value={(v[k] as string | number | null) ?? ""} onChange={set(k)} className={inputClass} /></Field>
        ))}
        <Field label="Remarks" className="col-span-2 md:col-span-3"><textarea value={v.remarks ?? ""} onChange={set("remarks")} className={`${inputClass} h-16 py-2`} /></Field>
      </div>
      <div className="mt-3"><FormError error={a.error} /></div>
    </Modal>
  );
}

function MoveDialog({ coil, locations, onClose }: { coil: Coil; locations: Option[]; onClose: () => void }) {
  const a = useAction();
  const [loc, setLoc] = useState<string | null>(coil.locationId);
  return (
    <Modal open onClose={onClose} title="Move to another location" description="Within the same warehouse. Use a stock transfer to move between warehouses." size="sm"
      footer={<><button className={buttonClass("secondary")} onClick={onClose}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => moveCoilAction(coil.id, loc), { success: onClose })}>Move</SubmitButton></>}>
      <Field label="Location"><Combobox value={loc} onChange={setLoc} options={locations} placeholder="Select location" /></Field>
      <div className="mt-3"><FormError error={a.error} /></div>
    </Modal>
  );
}

function QualityDialog({ coil, onClose }: { coil: Coil; onClose: () => void }) {
  const a = useAction();
  const [q, setQ] = useState(coil.qualityStatus);
  const [note, setNote] = useState("");
  return (
    <Modal open onClose={onClose} title="Quality status" size="sm"
      footer={<><button className={buttonClass("secondary")} onClick={onClose}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => setQualityAction(coil.id, q as "OK", note), { success: onClose })}>Update</SubmitButton></>}>
      <div className="space-y-3">
        <Field label="Quality status">
          <select value={q} onChange={(e) => setQ(e.target.value)} className={inputClass}>
            <option value="OK">OK: released for sale</option>
            <option value="PENDING_INSPECTION">Pending inspection (hold)</option>
            <option value="HOLD">Quality hold</option>
            <option value="REJECTED">Rejected (quarantine)</option>
          </select>
        </Field>
        <Field label="Note" required><textarea value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} h-16 py-2`} placeholder="Inspection result, reason…" /></Field>
        <FormError error={a.error} />
      </div>
    </Modal>
  );
}

function AdjustDialog({ coil, onClose }: { coil: Coil; onClose: () => void }) {
  const a = useAction();
  const [v, setV] = useState({ reason: "WEIGHT_CORRECTION", newWeightKg: String(coil.currentWeightKg), newStatus: "", reasonNote: "" });
  const diff = Number(v.newWeightKg) - coil.currentWeightKg;
  return (
    <Modal open onClose={onClose} title={`Stock adjustment: ${coil.coilNo}`} description="Adjustments are recorded with old and new values and may need approval before they apply." size="md"
      footer={<><button className={buttonClass("secondary")} onClick={onClose}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => requestAdjustmentAction({ coilId: coil.id, ...v }), { success: onClose })}>Submit adjustment</SubmitButton></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Reason" required>
          <select value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} className={inputClass}>
            {["WEIGHT_CORRECTION", "PHYSICAL_RECONCILIATION", "DAMAGED", "MISSING", "SCRAP", "QUALITY_CHANGE", "OTHER"].map((r) => <option key={r} value={r}>{r.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}</option>)}
          </select>
        </Field>
        <Field label="New status (optional)">
          <select value={v.newStatus} onChange={(e) => setV({ ...v, newStatus: e.target.value })} className={inputClass}>
            <option value="">No change</option>
            <option value="AVAILABLE">Available</option>
            <option value="DAMAGED">Damaged</option>
            <option value="QUARANTINED">Quarantined</option>
            <option value="QUALITY_HOLD">Quality hold</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </Field>
        <Field label="Current weight (kg)"><input disabled value={coil.currentWeightKg} className={inputClass} /></Field>
        <Field label="New weight (kg)" required error={a.fieldErrors.newWeightKg} hint={diff ? `${diff > 0 ? "+" : ""}${diff.toLocaleString("en-IN", { maximumFractionDigits: 3 })} kg` : "No weight change"}>
          <input type="number" step="any" min={0} value={v.newWeightKg} onChange={(e) => setV({ ...v, newWeightKg: e.target.value })} className={inputClass} />
        </Field>
        <Field label="Explanation" required error={a.fieldErrors.reasonNote} hint="What happened and how you verified it" className="col-span-2"><textarea value={v.reasonNote} onChange={(e) => setV({ ...v, reasonNote: e.target.value })} className={`${inputClass} h-16 py-2`} placeholder="e.g. Weighbridge recheck slip #4411; edge damage during unloading" /></Field>
      </div>
      <div className="mt-3"><FormError error={a.error} /></div>
    </Modal>
  );
}

function ReserveDialog({ coil, onClose }: { coil: Coil; onClose: () => void }) {
  const a = useAction();
  const [so, setSo] = useState<string | null>(null);
  const [items, setItems] = useState<{ id: string; label: string }[]>([]);
  const [item, setItem] = useState("");
  const [w, setW] = useState(String(coil.availableKg));
  const [allow, setAllow] = useState(false);
  const loadItems = async (soId: string | null) => {
    setSo(soId);
    setItems([]);
    setItem("");
    if (!soId) return;
    const r = await fetch(`/api/so-items/${soId}`);
    if (r.ok) {
      const d: { id: string; label: string }[] = await r.json();
      setItems(d);
      if (d.length === 1) setItem(d[0].id);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Reserve ${coil.coilNo}`} description={`${coil.availableKg.toLocaleString("en-IN")} kg available`} size="md"
      footer={<><button className={buttonClass("secondary")} onClick={onClose}>Cancel</button><SubmitButton type="button" pending={a.pending} done={a.done} disabled={!so || !item} disabledReason={!so ? "Choose a sales order first" : "Choose the order line this coil is for"} onClick={() => a.exec(() => reserveAction({ salesOrderId: so, salesOrderItemId: item, coilId: coil.id, weightKg: w, allowSpecMismatch: allow }), { success: onClose })}>Reserve</SubmitButton></>}>
      <div className="space-y-3">
        <Field label="Sales order" required><Combobox value={so} onChange={(v) => loadItems(v)} loadUrl="/api/lookup/sales-orders?open=1" placeholder="Search confirmed orders" /></Field>
        <Field label="Order line" required>
          <select value={item} onChange={(e) => setItem(e.target.value)} className={inputClass} disabled={!items.length} title={!items.length ? "Choose a sales order first" : undefined}>
            <option value="">{so ? "Select line" : "Choose a sales order first"}</option>
            {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
          </select>
        </Field>
        <Field label="Weight to reserve (kg)" required error={a.fieldErrors.weightKg} hint={`Up to ${coil.availableKg.toLocaleString("en-IN")} kg is free on this coil`}><input type="number" step="any" value={w} onChange={(e) => setW(e.target.value)} className={inputClass} /></Field>
        <label className="flex items-center gap-2 text-sm text-ink-2"><input type="checkbox" checked={allow} onChange={(e) => setAllow(e.target.checked)} className="accent-[#053874]" /> Allow if the coil spec differs from the order line</label>
        <FormError error={a.error} />
      </div>
    </Modal>
  );
}
