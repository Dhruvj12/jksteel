"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { Modal } from "@/components/client/dialogs";
import { cn } from "@/lib/utils";

type Row = { name: string; state: "waiting" | "reading" | "done" | "failed"; id?: string; error?: string };

/** Upload one or more E-Way Bills. Each file is read and checked; progress is shown per file. */
export function EwbUpload() {
  const sp = useSearchParams();
  const router = useRouter();
  const [open, setOpen] = useState(sp.get("upload") === "1");
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const dispatchId = sp.get("dispatch") ?? "";
  useEffect(() => { if (sp.get("upload") === "1") setOpen(true); }, [sp]);

  const upload = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    const list: Row[] = files.map((f) => ({ name: f.name, state: "waiting" }));
    setRows(list);
    for (const [i, f] of files.entries()) {
      list[i] = { ...list[i], state: "reading" };
      setRows([...list]);
      const fd = new FormData();
      fd.set("file", f);
      if (dispatchId) fd.set("dispatchId", dispatchId);
      const r = await fetch("/api/ewaybills", { method: "POST", body: fd });
      const d = await r.json().catch(() => ({ error: "Upload failed" }));
      list[i] = r.ok ? { ...list[i], state: "done", id: d.id } : { ...list[i], state: "failed", error: d.error };
      setRows([...list]);
    }
    setBusy(false);
    const ok = list.filter((x) => x.state === "done");
    if (ok.length === 1 && files.length === 1) { toast.success("E-Way Bill read — please verify it"); router.push(`/operations/eway-bills/${ok[0].id}`); }
    else { if (ok.length) toast.success(`${ok.length} E-Way Bill(s) uploaded`); router.refresh(); }
  };

  const close = () => { if (busy) return; setOpen(false); setRows([]); if (sp.get("upload")) router.replace("/operations/eway-bills"); };
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass("primary")}><FileUp className="h-4 w-4" /> Upload E-Way Bill</button>
      <Modal open={open} onClose={close} title="Upload E-Way Bills" description={dispatchId ? "The document will be linked to the dispatch you came from." : "PDF downloaded from the E-Way Bill portal, or a clear photo / scan. Each document is read automatically; you then check the details."}>
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (!busy) upload([...e.dataTransfer.files]); }}
          onClick={() => !busy && input.current?.click()}
          className={cn("flex cursor-pointer flex-col items-center justify-center rounded-[var(--radius-card)] border-2 border-dashed px-4 py-10 text-center transition-colors", drag ? "border-accent bg-accent-tint" : "border-accent-soft hover:bg-hover", busy && "pointer-events-none opacity-60")}>
          <FileUp className="mb-2 h-6 w-6 text-accent" />
          <p className="text-[14px] font-bold">Drop E-Way Bills here or click to choose</p>
          <p className="mt-0.5 text-[12.5px] text-muted">PDF, PNG, JPG · several at once is fine</p>
          <input ref={input} type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => upload([...(e.target.files ?? [])])} />
        </div>
        {rows.length > 0 && (
          <ul className="mt-4 space-y-2">
            {rows.map((r, i) => (
              <li key={i} className="flex items-start gap-2.5 rounded-[var(--radius-inner)] border-2 border-line px-3 py-2 text-[13px]">
                {r.state === "reading" ? <Loader2 className="mt-0.5 h-4 w-4 animate-spin text-accent" /> : r.state === "done" ? <CheckCircle2 className="mt-0.5 h-4 w-4 text-ok" /> : r.state === "failed" ? <XCircle className="mt-0.5 h-4 w-4 text-bad" /> : <span className="mt-1.5 h-2 w-2 rounded-full bg-line-strong" />}
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{r.name}</div>
                  <div className="text-[12px] text-muted">{r.state === "reading" ? "Reading the document…" : r.state === "done" ? <a href={`/operations/eway-bills/${r.id}`} className="font-bold text-accent underline">Open to verify</a> : r.state === "failed" ? <span className="text-bad">{r.error}</span> : "Waiting"}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </>
  );
}
