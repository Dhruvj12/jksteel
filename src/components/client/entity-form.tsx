"use client";

import { useState, type ReactNode } from "react";
import { Plus, Pencil } from "lucide-react";
import { buttonClass, inputClass, Field } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "./dialogs";
import { Combobox } from "./controls";
import { cn } from "@/lib/utils";

export type FieldDef = {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "textarea" | "checkbox" | "date" | "email" | "combobox" | "password";
  options?: { value: string; label: string }[];
  loadUrl?: string;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  span?: 1 | 2 | 3;
};

type Result = { ok: true; message?: string; data?: unknown } | { ok: false; error: string };

/**
 * A button that opens a modal form built from field definitions and submits to a server action.
 * `action` is called with the plain values object.
 */
export function EntityFormButton({
  title,
  description,
  fields,
  initial = {},
  action,
  label,
  icon = "plus",
  variant = "secondary",
  size = "md",
  cols = 2,
  submitLabel = "Save",
  children,
}: {
  title: string;
  description?: ReactNode;
  fields: FieldDef[];
  initial?: Record<string, unknown>;
  action: (values: Record<string, unknown>) => Promise<Result>;
  label?: ReactNode;
  icon?: "plus" | "edit" | "none";
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  cols?: 1 | 2 | 3;
  submitLabel?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<Record<string, unknown>>(initial);
  const a = useAction();
  const set = (k: string, val: unknown) => setV((x) => ({ ...x, [k]: val }));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    a.exec(() => action(v), { success: () => setOpen(false) });
  };
  return (
    <>
      <button type="button" onClick={() => { setV(initial); a.setError(null); setOpen(true); }} className={buttonClass(variant, size)}>
        {icon === "plus" && <Plus className="h-4 w-4" />}
        {icon === "edit" && <Pencil className="h-3.5 w-3.5" />}
        {label}
      </button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} title={title} description={description} size={cols === 3 ? "lg" : "md"}>
        <form onSubmit={submit}>
          <div className={cn("grid gap-3", cols === 1 && "grid-cols-1", cols === 2 && "grid-cols-1 sm:grid-cols-2", cols === 3 && "grid-cols-1 sm:grid-cols-3")}>
            {fields.map((f) => (
              <div key={f.name} className={cn(f.span === 2 && "sm:col-span-2", f.span === 3 && "sm:col-span-3", (f.type === "textarea") && cols > 1 && !f.span && "sm:col-span-2")}>
                {f.type === "checkbox" ? (
                  <label className="mt-6 flex items-center gap-2 text-sm text-ink-2">
                    <input type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} className="h-4 w-4 accent-[#053874]" /> {f.label}
                  </label>
                ) : (
                  <Field label={f.label} required={f.required} hint={f.hint} error={a.fieldErrors[f.name]}>
                    {f.type === "select" ? (
                      <select value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={inputClass} required={f.required}>
                        {!f.required && <option value="">—</option>}
                        {f.required && !v[f.name] && <option value="">Select…</option>}
                        {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    ) : f.type === "combobox" ? (
                      <Combobox value={(v[f.name] as string) ?? null} onChange={(x) => set(f.name, x ?? "")} options={f.options} loadUrl={f.loadUrl} placeholder={f.placeholder} />
                    ) : f.type === "textarea" ? (
                      <textarea value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} className={`${inputClass} h-20 py-2`} />
                    ) : (
                      <input type={f.type ?? "text"} step="any" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} required={f.required} className={inputClass} />
                    )}
                  </Field>
                )}
              </div>
            ))}
          </div>
          {children}
          <div className="mt-4"><FormError error={a.error} /></div>
          <div className="mt-4 flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" className={buttonClass("secondary")} onClick={() => setOpen(false)}>Cancel</button>
            <SubmitButton pending={a.pending} done={a.done}>{submitLabel}</SubmitButton>
          </div>
        </form>
      </Modal>
    </>
  );
}
