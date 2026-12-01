"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { buttonClass, Card, CardHeader, CardBody, Notice, StatusStepper } from "@/components/ui";
import { cn } from "@/lib/utils";

type Kind = "OPENING_STOCK" | "PRODUCTS" | "CUSTOMERS" | "SUPPLIERS";
type Preview = { rows: number; errors: { row: number; message: string }[]; sample: Record<string, string>[]; summary: string };

const KINDS: { value: Kind; label: string; text: string }[] = [
  { value: "OPENING_STOCK", label: "Opening stock", text: "Your existing coils, one row per coil" },
  { value: "PRODUCTS", label: "Products", text: "The product master" },
  { value: "CUSTOMERS", label: "Customers", text: "Customer list with GSTINs" },
  { value: "SUPPLIERS", label: "Suppliers", text: "Supplier list" },
];

/** Three steps: choose → check (nothing is saved) → import (all rows or none). */
export function Importer({ templates }: { templates: Record<Kind, { columns: string[]; required: string[]; help: string }> }) {
  const [kind, setKind] = useState<Kind>("OPENING_STOCK");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<"check" | "import" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const t = templates[kind];

  const send = async (mode: "preview" | "commit") => {
    if (!file) return;
    setBusy(mode === "preview" ? "check" : "import"); setError(null);
    const fd = new FormData(); fd.set("kind", kind); fd.set("mode", mode); fd.set("file", file);
    const r = await fetch("/api/import", { method: "POST", body: fd });
    const d = await r.json().catch(() => ({ error: "The server did not respond. Try again." }));
    setBusy(null);
    if (!r.ok) { setError(d.error); return; }
    if (mode === "preview") setPreview(d.preview);
    else { setDone(d.message); toast.success(d.message); setPreview(null); setFile(null); router.refresh(); }
  };
  const step = done ? "3" : preview ? "2" : "1";
  const reset = () => { setFile(null); setPreview(null); setError(null); setDone(null); if (input.current) input.current.value = ""; };

  return (
    <div className="space-y-6">
      <Card className="px-6 py-4"><StatusStepper current={step} steps={[{ key: "1", label: "Choose file" }, { key: "2", label: "Check rows" }, { key: "3", label: "Imported" }]} /></Card>
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="1 · What are you importing?" />
          <CardBody className="space-y-5">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {KINDS.map((k) => (
                <button key={k.value} type="button" onClick={() => { setKind(k.value); reset(); }} aria-pressed={kind === k.value}
                  className={cn("rounded-[var(--radius-control)] border-2 px-4 py-3 text-left transition-colors", kind === k.value ? "border-accent bg-accent-tint" : "border-line hover:border-accent-soft")}>
                  <div className={cn("text-[14px] font-extrabold", kind === k.value && "text-accent")}>{k.label}</div>
                  <div className="text-[12.5px]">{k.text}</div>
                </button>
              ))}
            </div>
            <div
              onClick={() => !busy && input.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { setFile(f); setPreview(null); setDone(null); } }}
              className="flex cursor-pointer flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed border-accent-soft px-4 py-8 text-center hover:bg-hover">
              <FileSpreadsheet className="mb-2 h-6 w-6 text-accent" />
              <p className="text-[14px] font-bold">{file ? file.name : "Drop a .csv or .xlsx file, or click to choose"}</p>
              <p className="text-[12.5px] text-muted">{file ? `${(file.size / 1024).toFixed(0)} KB · click to change` : "Use the template so the columns match"}</p>
              <input ref={input} type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setPreview(null); setDone(null); }} />
            </div>
            {error && <Notice tone="bad" title="Could not read the file">{error}</Notice>}
            {done && <Notice tone="ok" title="Imported">{done}</Notice>}
            <div className="flex flex-wrap justify-end gap-2.5">
              {(file || preview || done) && <button type="button" className={buttonClass("ghost")} onClick={reset}>Start again</button>}
              <button type="button" disabled={!file || !!busy} title={!file ? "Choose a file first" : undefined} onClick={() => send("preview")} className={buttonClass(preview ? "secondary" : "primary")}>
                {busy === "check" && <Loader2 className="h-4 w-4 animate-spin" />} Check file (nothing is saved)
              </button>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Template" actions={<a href={`/api/import?template=${kind}`} className={buttonClass("secondary", "sm")}><Download className="h-3.5 w-3.5" /> Download</a>} />
          <CardBody className="space-y-3 text-[13px]">
            <p>{t.help}</p>
            <div>
              <div className="eyebrow mb-1.5">Columns</div>
              <div className="flex flex-wrap gap-1">{t.columns.map((c) => <span key={c} className={cn("rounded-md border-2 px-1.5 py-0.5 text-[11.5px] font-semibold", t.required.includes(c) ? "border-accent text-accent" : "border-line")}>{c}{t.required.includes(c) && " *"}</span>)}</div>
            </div>
          </CardBody>
        </Card>
      </div>

      {preview && (
        <Card>
          <CardHeader title="2 · Check result" description={`${preview.rows} row(s) read · ${preview.summary}`} />
          <CardBody className="space-y-4">
            {preview.errors.length === 0 ? (
              <div className="flex items-center gap-2 text-[14px] font-bold text-ok"><CheckCircle2 className="h-5 w-5" /> Every row is valid. Nothing has been saved yet.</div>
            ) : (
              <>
                <div className="flex items-center gap-2 text-[14px] font-bold text-bad"><XCircle className="h-5 w-5" /> {preview.errors.length} problem(s). Fix them in the file and check again. Nothing will be imported until every row is valid.</div>
                <ul className="max-h-72 space-y-1 overflow-y-auto rounded-[var(--radius-control)] border-2 border-bad/30 p-3 text-[13px]">
                  {preview.errors.map((e, i) => <li key={i}><b>{e.row ? `Row ${e.row}` : "File"}:</b> {e.message}</li>)}
                </ul>
              </>
            )}
            {preview.sample.length > 0 && (
              <div className="overflow-x-auto">
                <div className="eyebrow mb-1.5">First rows as read</div>
                <table className="w-full text-[12.5px]"><thead><tr>{Object.keys(preview.sample[0]).map((k) => <th key={k} className="border-b-2 border-line px-2 py-1.5 text-left font-bold">{k}</th>)}</tr></thead>
                  <tbody>{preview.sample.map((r, i) => <tr key={i}>{Object.keys(preview.sample[0]).map((k) => <td key={k} className="border-b border-line px-2 py-1.5">{r[k]}</td>)}</tr>)}</tbody></table>
              </div>
            )}
            <div className="flex justify-end">
              <button type="button" disabled={preview.errors.length > 0 || !!busy} title={preview.errors.length ? "Fix the problems first" : undefined} onClick={() => send("commit")} className={buttonClass("primary")}>
                {busy === "import" && <Loader2 className="h-4 w-4 animate-spin" />} Import {preview.rows} row(s)
              </button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
