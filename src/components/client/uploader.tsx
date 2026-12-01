"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload, Loader2 } from "lucide-react";
import { buttonClass, inputClass } from "@/components/ui";
import { Modal } from "./dialogs";

export function Uploader({ entityType, entityId, docTypes, defaultDocType = "OTHER" }: { entityType: string; entityId: string; docTypes: string[]; defaultDocType?: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [docType, setDocType] = useState(defaultDocType);
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const upload = async () => {
    if (!files.length) return;
    setBusy(true);
    let ok = 0;
    setProgress(0);
    for (const [i, f] of files.entries()) {
      setProgress(i);
      const fd = new FormData();
      fd.set("file", f);
      fd.set("docType", docType);
      fd.set("entityType", entityType);
      fd.set("entityId", entityId);
      if (title) fd.set("title", files.length > 1 ? `${title} (${f.name})` : title);
      const r = await fetch("/api/documents", { method: "POST", body: fd });
      if (r.ok) ok++;
      else toast.error(`${f.name}: ${(await r.json().catch(() => ({ error: "Upload failed" }))).error}`);
    }
    setProgress(files.length);
    setBusy(false);
    if (ok) {
      toast.success(`${ok} file${ok > 1 ? "s" : ""} uploaded`);
      setOpen(false);
      setFiles([]);
      setTitle("");
      router.refresh();
    }
  };

  return (
    <>
      <button type="button" className={buttonClass("secondary", "sm")} onClick={() => setOpen(true)}><Upload className="h-3.5 w-3.5" /> Attach</button>
      <Modal open={open} onClose={() => !busy && setOpen(false)} title="Attach documents" size="sm"
        footer={<>
          <button className={buttonClass("secondary")} onClick={() => setOpen(false)} disabled={busy}>Cancel</button>
          <button className={buttonClass("primary")} onClick={upload} disabled={busy || !files.length} title={!files.length ? "Choose at least one file first" : undefined}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{busy && files.length > 1 ? `Uploading ${Math.min(progress + 1, files.length)} of ${files.length}` : "Upload"}</button>
        </>}
      >
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); setFiles([...e.dataTransfer.files]); }}
          onClick={() => input.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-8 text-center transition-colors ${drag ? "border-accent bg-accent-soft/50" : "border-line-strong hover:bg-subtle"}`}
        >
          <Upload className="mb-2 h-5 w-5 text-muted" />
          <p className="text-sm font-medium">Drop files or click to browse</p>
          <p className="text-xs text-muted">PDF, PNG, JPG, WEBP</p>
          <input ref={input} type="file" multiple accept="application/pdf,image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </div>
        {busy && files.length > 1 && (
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuemin={0} aria-valuemax={files.length} aria-valuenow={progress}>
            <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-[var(--ease-in-out-move)]" style={{ width: `${(progress / files.length) * 100}%` }} />
          </div>
        )}
        {files.length > 0 && <ul className="mt-3 space-y-1 text-sm">{files.map((f) => <li key={f.name} className="truncate text-ink-2">{f.name} <span className="text-muted">({(f.size / 1024).toFixed(0)} KB)</span></li>)}</ul>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-ink-2">Document type</span>
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className={inputClass}>
              {docTypes.map((d) => <option key={d} value={d}>{d.replace(/_/g, " ")}</option>)}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-ink-2">Title (optional)</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} placeholder="e.g. Mill test certificate" />
          </label>
        </div>
      </Modal>
    </>
  );
}
