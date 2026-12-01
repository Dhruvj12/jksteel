"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { buttonClass, inputClass, Field, Card, CardHeader, CardBody } from "@/components/ui";
import { Combobox, type Option } from "./controls";
import { useAction, FormError, SubmitButton } from "./dialogs";
import { cn } from "@/lib/utils";

/**
 * One form engine for every business document (PO, SO, GRN, dispatch, processing job, transfer, return):
 * header fields on top, an editable table of lines below, totals, and a single primary action
 * in the same bottom-right spot on every screen.
 *
 * URL templates like "/api/lookup/coils?warehouseId={warehouseId}" are filled from the header values,
 * so a line picker only shows records that fit what was chosen above (and says what to choose first).
 */

type Values = Record<string, unknown>;
type Result = { ok: true; message?: string; data?: unknown } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type DocField = {
  name: string;
  label: string;
  type?: "text" | "number" | "select" | "textarea" | "checkbox" | "date" | "combobox";
  options?: { value: string; label: string }[];
  loadUrl?: string;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  span?: 1 | 2 | 3 | 4;
  /** Copy values from the picked option's meta into other header fields: { targetField: metaKey } */
  fill?: Record<string, string>;
  /** After picking, fetch this URL ({value} = picked id) and use the rows as the document's lines */
  linesUrl?: string;
  /** Show only when another header field has one of these values */
  showIf?: { field: string; in: string[] };
};

export type LineCol = {
  key: string;
  label: string;
  type?: "text" | "number" | "select" | "combobox" | "checkbox";
  options?: { value: string; label: string }[];
  /** Options fetched from a URL returning [{ id, label }] */
  optionsUrl?: string;
  loadUrl?: string;
  required?: boolean;
  width?: string;
  placeholder?: string;
  /** Copy picked option meta into other cells of the same row: { targetKey: metaKey } */
  fill?: Record<string, string>;
  sum?: boolean;
  unit?: string;
};

export type LinesDef = { name: string; title: string; description?: string; columns: LineCol[]; empty?: Values; addLabel?: string; minRows?: number };

function fillTemplate(t: string | undefined, header: Values, extra: Values = {}): { url: string | null; missing: string[] } {
  if (!t) return { url: null, missing: [] };
  const missing: string[] = [];
  const url = t.replace(/\{(\w+)\}/g, (_, k: string) => {
    const v = extra[k] ?? header[k];
    if (v === undefined || v === null || v === "") { missing.push(k); return ""; }
    return encodeURIComponent(String(v));
  });
  return { url: missing.length ? null : url, missing };
}

function useRemoteOptions(url: string | null) {
  const [opts, setOpts] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    if (!url) { setOpts([]); return; }
    let live = true;
    fetch(url).then((r) => (r.ok ? r.json() : [])).then((d: { id?: string; value?: string; label: string }[]) => {
      if (live) setOpts(d.map((x) => ({ value: String(x.id ?? x.value), label: x.label })));
    }).catch(() => {});
    return () => { live = false; };
  }, [url]);
  return opts;
}

export function DocForm({
  header,
  headerTitle = "Details",
  cols = 3,
  lines,
  initial,
  action,
  submitLabel,
  redirectTo,
  cancelHref,
  footerNote,
  children,
}: {
  header: DocField[];
  headerTitle?: string;
  cols?: 2 | 3 | 4;
  lines?: LinesDef;
  initial: Values;
  action: (values: Values) => Promise<Result>;
  submitLabel: string;
  /** e.g. "/orders/purchase/{id}" — {id} is taken from the action's returned data */
  redirectTo: string;
  cancelHref: string;
  footerNote?: ReactNode;
  children?: ReactNode;
}) {
  const [v, setV] = useState<Values>(() => {
    const base = { ...initial };
    if (lines && !Array.isArray(base[lines.name])) base[lines.name] = Array.from({ length: lines.minRows ?? 1 }, () => ({ ...(lines.empty ?? {}) }));
    return base;
  });
  const a = useAction();
  const set = (k: string, val: unknown) => setV((x) => ({ ...x, [k]: val }));
  const rows = (lines ? (v[lines.name] as Values[]) : []) ?? [];
  const setRows = (r: Values[]) => lines && set(lines.name, r);
  const setCell = (i: number, patch: Values) => setRows(rows.map((r, n) => (n === i ? { ...r, ...patch } : r)));

  const pickHeader = async (f: DocField, value: string | null, opt?: Option) => {
    const patch: Values = { [f.name]: value ?? "", [`${f.name}__label`]: opt?.label };
    if (f.fill && opt?.meta) for (const [target, metaKey] of Object.entries(f.fill)) if (opt.meta[metaKey] !== undefined && opt.meta[metaKey] !== null) patch[target] = opt.meta[metaKey];
    setV((x) => ({ ...x, ...patch }));
    if (f.linesUrl && lines && value) {
      const r = await fetch(f.linesUrl.replace("{value}", encodeURIComponent(value)));
      if (r.ok) {
        const d: Values[] = await r.json();
        const blank = rows.every((row) => !Object.entries(row).some(([k, val]) => val && !(k in (lines.empty ?? {}))));
        if (d.length && (blank || confirm("Replace the current lines with the lines from the selected document?"))) setRows(d.map((x) => ({ ...(lines.empty ?? {}), ...x })));
      }
    }
  };

  const visible = (f: DocField) => !f.showIf || f.showIf.in.includes(String(v[f.showIf.field] ?? ""));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...v };
    if (lines) payload[lines.name] = rows.filter((r) => lines.columns.some((c) => c.required && r[c.key] !== undefined && r[c.key] !== ""));
    a.exec(() => action(payload), { redirect: (d) => redirectTo.replace("{id}", String((d as { id?: string })?.id ?? "")) });
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card>
        <CardHeader title={headerTitle} />
        <CardBody className={cn("grid grid-cols-1 gap-x-5 gap-y-4", cols === 2 && "sm:grid-cols-2", cols === 3 && "sm:grid-cols-2 lg:grid-cols-3", cols === 4 && "sm:grid-cols-2 lg:grid-cols-4")}>
          {header.filter(visible).map((f) => (
            <div key={f.name} className={cn(f.span === 2 && "sm:col-span-2", f.span === 3 && "sm:col-span-2 lg:col-span-3", f.span === 4 && "sm:col-span-2 lg:col-span-4", f.type === "textarea" && !f.span && "sm:col-span-2")}>
              <HeaderInput f={f} v={v} set={set} pick={pickHeader} error={a.fieldErrors[f.name]} />
            </div>
          ))}
        </CardBody>
      </Card>

      {lines && <LinesTable def={lines} rows={rows} header={v} setRows={setRows} setCell={setCell} errors={a.fieldErrors} />}

      {children}

      <FormError error={a.error} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-[13px] text-ink-2">{footerNote}</div>
        <div className="flex gap-2.5">
          <Link href={cancelHref} className={buttonClass("ghost")}>Cancel</Link>
          <SubmitButton pending={a.pending} done={a.done}>{submitLabel}</SubmitButton>
        </div>
      </div>
    </form>
  );
}

function HeaderInput({ f, v, set, pick, error }: { f: DocField; v: Values; set: (k: string, val: unknown) => void; pick: (f: DocField, value: string | null, o?: Option) => void; error?: string }) {
  const tpl = fillTemplate(f.loadUrl, v);
  if (f.type === "checkbox") {
    return (
      <label className="mt-7 flex items-center gap-2 text-[13.5px] font-semibold text-ink">
        <input type="checkbox" checked={!!v[f.name]} onChange={(e) => set(f.name, e.target.checked)} /> {f.label}
      </label>
    );
  }
  return (
    <Field label={f.label} required={f.required} hint={f.loadUrl && !tpl.url ? `Choose ${tpl.missing.map((m) => m.replace(/Id$/, "")).join(", ")} first` : f.hint} error={error}>
      {f.type === "select" ? (
        <select value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} className={inputClass}>
          {(!f.required || !v[f.name]) && <option value="">{f.required ? "Select…" : "—"}</option>}
          {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : f.type === "combobox" ? (
        <Combobox value={(v[f.name] as string) || null} onChange={(x, o) => pick(f, x, o)} options={f.options} loadUrl={f.loadUrl ? tpl.url ?? undefined : undefined} disabled={!!f.loadUrl && !tpl.url} placeholder={f.placeholder ?? "Search…"} selectedLabel={v[`${f.name}__label`] as string | undefined} />
      ) : f.type === "textarea" ? (
        <textarea value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} className={`${inputClass} h-20 py-2`} />
      ) : (
        <input type={f.type ?? "text"} step="any" value={String(v[f.name] ?? "")} onChange={(e) => set(f.name, e.target.value)} placeholder={f.placeholder} className={inputClass} />
      )}
    </Field>
  );
}

function LinesTable({ def, rows, header, setRows, setCell, errors }: { def: LinesDef; rows: Values[]; header: Values; setRows: (r: Values[]) => void; setCell: (i: number, p: Values) => void; errors: Record<string, string> }) {
  const sums = useMemo(() => def.columns.filter((c) => c.sum).map((c) => ({ c, total: rows.reduce((s, r) => s + (Number(r[c.key]) || 0), 0) })), [rows, def.columns]);
  const lineErrors = Object.entries(errors).filter(([k]) => k.startsWith(`${def.name}.`));
  return (
    <Card>
      <CardHeader title={def.title} description={def.description}
        actions={<button type="button" onClick={() => setRows([...rows, { ...(def.empty ?? {}) }])} className={buttonClass("secondary", "sm")}><Plus className="h-4 w-4" /> {def.addLabel ?? "Add line"}</button>} />
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead className="border-b-2 border-line text-left text-[11px] font-bold uppercase tracking-[0.08em] text-ink">
            <tr>
              <th className="w-10 py-3 pl-6 pr-2">#</th>
              {def.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-2 py-3" style={{ minWidth: c.width ?? (c.type === "combobox" ? "260px" : c.type === "number" ? "110px" : "130px") }}>{c.label}{c.required && <span className="text-bad">*</span>}</th>)}
              <th className="w-12 pr-6" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-line align-top last:border-0">
                <td className="num py-3 pl-6 pr-2 pt-5 font-bold text-muted">{i + 1}</td>
                {def.columns.map((c) => (
                  <td key={c.key} className="px-2 py-2.5">
                    <LineCell c={c} row={r} header={header} onChange={(p) => setCell(i, p)} />
                    {errors[`${def.name}.${i}.${c.key}`] && <div className="mt-1 text-[11.5px] font-semibold text-bad">{errors[`${def.name}.${i}.${c.key}`]}</div>}
                  </td>
                ))}
                <td className="pr-6 pt-3.5 text-right">
                  <button type="button" onClick={() => setRows(rows.filter((_, n) => n !== i))} disabled={rows.length <= (def.minRows ?? 1)}
                    title={rows.length <= (def.minRows ?? 1) ? "At least one line is needed" : "Remove this line"} aria-label="Remove line"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-bad-soft hover:text-bad disabled:opacity-30 disabled:hover:bg-transparent">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          {sums.length > 0 && (
            <tfoot className="border-t-2 border-line">
              <tr>
                <td className="py-3 pl-6 text-[11px] font-bold uppercase tracking-[0.08em]" colSpan={1}>Total</td>
                {def.columns.map((c) => {
                  const s = sums.find((x) => x.c.key === c.key);
                  return <td key={c.key} className="num px-2 py-3 text-[14px] font-extrabold">{s ? `${s.total.toLocaleString("en-IN", { maximumFractionDigits: 3 })}${c.unit ? ` ${c.unit}` : ""}` : ""}</td>;
                })}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {lineErrors.length > 0 && !lineErrors.some(([k]) => /\.\d+\./.test(k)) && <div className="px-6 pb-4 text-[12.5px] font-semibold text-bad">{lineErrors[0][1]}</div>}
    </Card>
  );
}

function LineCell({ c, row, header, onChange }: { c: LineCol; row: Values; header: Values; onChange: (p: Values) => void }) {
  const tpl = fillTemplate(c.loadUrl, header, row);
  const optTpl = fillTemplate(c.optionsUrl, header, row);
  const remote = useRemoteOptions(c.optionsUrl ? optTpl.url : null);
  const val = row[c.key];
  if (c.type === "checkbox") return <input type="checkbox" checked={!!val} onChange={(e) => onChange({ [c.key]: e.target.checked })} className="mt-3" />;
  if (c.type === "combobox") {
    return (
      <Combobox
        value={(val as string) || null}
        onChange={(x, o) => {
          const p: Values = { [c.key]: x ?? "" };
          if (c.fill && o?.meta) for (const [t, m] of Object.entries(c.fill)) if (o.meta[m] !== undefined && o.meta[m] !== null) p[t] = o.meta[m];
          if (o) p[`${c.key}__label`] = o.label;
          onChange(p);
        }}
        options={c.options}
        loadUrl={c.loadUrl ? tpl.url ?? undefined : undefined}
        disabled={!!c.loadUrl && !tpl.url}
        placeholder={c.loadUrl && !tpl.url ? `Choose ${tpl.missing.map((m) => m.replace(/Id$/, "")).join(", ")} first` : c.placeholder ?? "Search…"}
        selectedLabel={row[`${c.key}__label`] as string | undefined}
      />
    );
  }
  if (c.type === "select" || c.optionsUrl) {
    const opts = c.optionsUrl ? remote : c.options ?? [];
    return (
      <select value={String(val ?? "")} onChange={(e) => onChange({ [c.key]: e.target.value })} className={inputClass} disabled={!!c.optionsUrl && !optTpl.url}>
        <option value="">{c.optionsUrl && !optTpl.url ? `Choose ${optTpl.missing.map((m) => m.replace(/Id$/, "")).join(", ")} first` : c.required ? "Select…" : "—"}</option>
        {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    );
  }
  return <input type={c.type ?? "text"} step="any" value={String(val ?? "")} placeholder={c.placeholder} onChange={(e) => onChange({ [c.key]: e.target.value })} className={cn(inputClass, c.type === "number" && "num text-right")} />;
}
