"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Loader2, CornerDownLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui";
import { cn } from "@/lib/utils";
import type { SearchHit } from "@/server/services/search";

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 10);
    } else {
      setQ("");
      setHits([]);
    }
  }, [open]);

  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); return; }
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d: SearchHit[]) => { setHits(Array.isArray(d) ? d : []); setActive(0); })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 180);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);

  const groups = useMemo(() => {
    const m = new Map<string, SearchHit[]>();
    for (const h of hits) m.set(h.group, [...(m.get(h.group) ?? []), h]);
    return [...m.entries()];
  }, [hits]);

  const go = (h: SearchHit) => {
    onClose();
    if (h.href.startsWith("/api/")) window.open(h.href, "_blank");
    else router.push(h.href);
  };

  if (!open) return null;
  let idx = -1;
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[10vh]">
      <div className="absolute inset-0 bg-ink/25 animate-fade-in" onClick={onClose} />
      <div className="relative w-full max-w-2xl overflow-hidden rounded-[var(--radius-card)] border-2 border-accent bg-surface shadow-[var(--shadow-pop)] animate-pop-in">
        <div className="flex items-center gap-2.5 border-b border-line px-4">
          {loading ? <Loader2 className="h-4 w-4 animate-spin text-faint" /> : <Search className="h-4 w-4 text-faint" />}
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter" && hits[active]) go(hits[active]);
            }}
            placeholder="Coil ID, SKU, grade, 1250, SO / PO / GRN, E-Way Bill no., invoice, customer…"
            className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
          <kbd className="rounded-md border-2 border-line px-1.5 text-[11px] font-semibold text-ink">Esc</kbd>
        </div>
        <div className="max-h-[60vh] overflow-y-auto py-2">
          {q.trim().length < 2 && <p className="px-4 py-6 text-center text-sm text-muted">Type at least 2 characters. Numbers match thickness and width too.</p>}
          {q.trim().length >= 2 && !loading && hits.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted">No results for “{q}”.</p>}
          {groups.map(([g, items]) => (
            <div key={g} className="mb-1">
              <div className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-faint">{g}</div>
              {items.map((h) => {
                idx++;
                const i = idx;
                return (
                  <button key={`${g}-${h.id}`} onMouseEnter={() => setActive(i)} onClick={() => go(h)} className={cn("flex w-full items-center gap-3 px-4 py-2 text-left", i === active && "bg-hover")}>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{h.title}</div>
                      {h.sub && <div className="truncate text-xs text-muted">{h.sub}</div>}
                    </div>
                    {h.status && <StatusBadge status={h.status} />}
                    {i === active && <CornerDownLeft className="h-3.5 w-3.5 text-faint" />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
