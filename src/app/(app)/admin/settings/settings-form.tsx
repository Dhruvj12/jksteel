"use client";

import { useState } from "react";
import { Field, inputClass, Card, CardHeader, CardBody } from "@/components/ui";
import { useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { cn } from "@/lib/utils";
import { saveSettingsAction } from "../actions";
import type { AppSettings } from "@/server/services/settings";

export type SettingField = { name: string; label: string; type?: "text" | "number" | "checkbox" | "list" | "textarea"; hint?: string; span?: 2 };

/** One settings section as a plain inline form, saved on its own. */
export function SettingsForm({ section, title, description, fields, initial }: { section: keyof AppSettings; title: string; description?: string; fields: SettingField[]; initial: Record<string, unknown> }) {
  const toForm = (v: Record<string, unknown>) => Object.fromEntries(fields.map((f) => [f.name, f.type === "list" ? ((v[f.name] as unknown[]) ?? []).join(", ") : v[f.name] ?? ""]));
  const [v, setV] = useState<Record<string, unknown>>(toForm(initial));
  const a = useAction();
  const changed = JSON.stringify(v) !== JSON.stringify(toForm(initial));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const out = Object.fromEntries(fields.map((f) => [f.name, f.type === "list" ? String(v[f.name] ?? "").split(",").map((s) => s.trim()).filter(Boolean) : v[f.name]]));
    a.exec(() => saveSettingsAction(section, out));
  };
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <CardBody>
        <form onSubmit={submit}>
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
            {fields.map((f) => f.type === "checkbox" ? (
              <label key={f.name} className={cn("flex items-start gap-2.5 text-[13.5px] font-semibold", f.span === 2 && "sm:col-span-2")}>
                <input type="checkbox" className="mt-0.5" checked={!!v[f.name]} onChange={(e) => setV({ ...v, [f.name]: e.target.checked })} />
                <span>{f.label}{f.hint && <span className="block text-[12px] font-normal text-muted">{f.hint}</span>}</span>
              </label>
            ) : (
              <Field key={f.name} label={f.label} hint={f.hint} error={a.fieldErrors[f.name]} className={cn(f.span === 2 && "sm:col-span-2")}>
                {f.type === "textarea"
                  ? <textarea value={String(v[f.name] ?? "")} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} className={`${inputClass} h-20 py-2`} />
                  : <input type={f.type === "number" ? "number" : "text"} step="any" value={String(v[f.name] ?? "")} onChange={(e) => setV({ ...v, [f.name]: e.target.value })} className={inputClass} />}
              </Field>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-end gap-3">
            <FormError error={a.error} />
            <SubmitButton pending={a.pending} done={a.done} disabled={!changed} disabledReason="Nothing has been changed">Save</SubmitButton>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
