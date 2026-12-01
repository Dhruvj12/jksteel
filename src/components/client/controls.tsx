"use client";

import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Search, X, Loader2, ChevronDown, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/ui";

function useParamSetter() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [pending, start] = useTransition();
  const set = (patch: Record<string, string | null | undefined>) => {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === undefined || v === "") next.delete(k);
      else next.set(k, v);
    }
    if (!("page" in patch)) next.delete("page");
    start(() => router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false }));
  };
  return { set, sp, pending };
}

/** Debounced search box bound to a URL parameter (default `q`). */
export function SearchBox({ placeholder = "Search…", param = "q", className }: { placeholder?: string; param?: string; className?: string }) {
  const { set, sp, pending } = useParamSetter();
  const [v, setV] = useState(sp.get(param) ?? "");
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const t = setTimeout(() => set({ [param]: v.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <div className={cn("relative w-full sm:w-72", className)}>
      {pending ? <Loader2 className="absolute left-3 top-3 h-4 w-4 animate-spin text-accent" /> : <Search className="absolute left-3 top-3 h-4 w-4 text-accent" />}
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} className={cn(inputClass, "pl-9 pr-8")} />
      {v && (
        <button type="button" onClick={() => setV("")} className="absolute right-2.5 top-2.5 rounded p-0.5 text-muted hover:text-ink" aria-label="Clear search">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

/** Dropdown filter bound to a URL parameter. */
export function FilterSelect({ param, label, options, className }: { param: string; label: string; options: { value: string; label: string }[]; className?: string }) {
  const { set, sp } = useParamSetter();
  const value = sp.get(param) ?? "";
  return (
    <select
      value={value}
      onChange={(e) => set({ [param]: e.target.value || null })}
      aria-label={label}
      className={cn(inputClass, "w-auto min-w-[150px] appearance-none pr-8 text-[13px] font-semibold", value ? "!border-accent bg-accent-tint text-accent" : "text-ink", className)}
    >
      <option value="">Any {label.toLowerCase()}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

/**
 * Numeric range / text filter input bound to a URL parameter.
 * The label stays visible inside the field once a value is typed (a placeholder alone disappears,
 * leaving "0.5" with no hint that it means "thickness min").
 */
export function FilterInput({ param, placeholder, label, className, type = "text" }: { param: string; placeholder: string; label?: string; className?: string; type?: string }) {
  const { set, sp } = useParamSetter();
  const [v, setV] = useState(sp.get(param) ?? "");
  const tag = label ?? placeholder;
  const active = !!sp.get(param);
  return (
    <label className={cn(inputClass, "flex w-28 items-center gap-1 pr-1.5 text-[13px] focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15", active && "border-accent bg-accent-tint", className)}>
      {v && type !== "date" && <span className="shrink-0 text-[11px] font-bold text-accent">{tag}</span>}
      <input
        type={type}
        value={v}
        placeholder={placeholder}
        aria-label={tag}
        title={tag}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => set({ [param]: v || null })}
        onKeyDown={(e) => e.key === "Enter" && set({ [param]: v || null })}
        className="bare h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint"
      />
    </label>
  );
}

export type FilterLabels = Record<string, { label: string; values?: Record<string, string>; format?: "date" }>;

/**
 * Active filters stay visible as removable chips above results ("Warehouse: Taloja x"),
 * so people always know why a list looks the way it does.
 */
export function ActiveFilters({ labels, ignore = [] as string[], summary }: { labels: FilterLabels; ignore?: string[]; summary?: ReactNode }) {
  const { set, sp } = useParamSetter();
  const chips = [...sp.entries()].filter(([k, v]) => v && labels[k] && !ignore.includes(k));
  if (!chips.length && !summary) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b-2 border-line bg-surface px-6 py-2.5" aria-label="Results and active filters">
      {summary && <span className="num mr-2 text-[13px] text-muted" aria-live="polite">{summary}</span>}
      {chips.length > 0 && <span className="eyebrow mr-0.5">Filtered by</span>}
      {chips.map(([k, v]) => {
        const def = labels[k];
        const shown = def.values?.[v] ?? (def.format === "date" ? new Date(v).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : v);
        return (
          <button key={k} type="button" onClick={() => set({ [k]: null })} className="group inline-flex h-7 items-center gap-1 rounded-full border-2 border-accent-soft bg-accent-tint pl-2.5 pr-1.5 text-[12.5px] text-accent transition-colors hover:border-accent active:translate-y-px" aria-label={`Remove filter ${def.label}: ${shown}`}>
            <span className="font-medium text-ink">{def.label}:</span> <span className="max-w-[180px] truncate font-bold">{shown}</span>
            <X className="h-3.5 w-3.5 opacity-60 group-hover:opacity-100" />
          </button>
        );
      })}
      {chips.length > 1 && <button type="button" onClick={() => set(Object.fromEntries(chips.map(([k]) => [k, null])))} className="ml-1 text-[12.5px] font-bold text-accent underline-offset-2 hover:underline">Clear all</button>}
    </div>
  );
}

export function ClearFilters({ keep = [] as string[] }) {
  const { set, sp } = useParamSetter();
  const active = [...sp.keys()].filter((k) => !["page", "sort", "dir", ...keep].includes(k));
  if (!active.length) return null;
  return (
    <button type="button" onClick={() => set(Object.fromEntries(active.map((k) => [k, null])))} className="inline-flex h-10 items-center gap-1 px-2 text-[13px] font-bold text-accent hover:underline">
      <X className="h-3.5 w-3.5" /> Clear
    </button>
  );
}

// ----------------------------------------------------------------------------
// Combobox (searchable select). Works with static options or an async loader URL.
// ----------------------------------------------------------------------------

export type Option = { value: string; label: string; sub?: string; meta?: Record<string, unknown> };

export function Combobox({
  value,
  onChange,
  options,
  loadUrl,
  placeholder = "Select…",
  disabled,
  className,
  name,
  allowClear = true,
  selectedLabel,
}: {
  value: string | null | undefined;
  onChange: (value: string | null, option?: Option) => void;
  options?: Option[];
  loadUrl?: string; // GET {loadUrl}&q=… returns Option[]
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  name?: string;
  allowClear?: boolean;
  /** Label to show for an already-chosen value whose option is not loaded yet (e.g. when editing). */
  selectedLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [remote, setRemote] = useState<Option[]>([]);
  const [loading, setLoading] = useState(false);
  const [active, setActive] = useState(0);
  const [selectedCache, setSelectedCache] = useState<Option | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  // The list is positioned on screen (fixed), anchored to the field, so a scrolling table or card
  // can never clip it. It opens upwards when there is not enough room below.
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; up: boolean } | null>(null);
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = triggerRef.current?.getBoundingClientRect();
      if (!r) return;
      const below = window.innerHeight - r.bottom;
      const up = below < 320 && r.top > below;
      const width = Math.max(r.width, 260);
      const left = Math.min(r.left, window.innerWidth - width - 8);
      setPos(up ? { left, width, bottom: window.innerHeight - r.top + 6, up } : { left, width, top: r.bottom + 6, up });
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [open]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (!loadUrl || !open) return;
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(() => {
      fetch(`${loadUrl}${loadUrl.includes("?") ? "&" : "?"}q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => (r.ok ? r.json() : []))
        .then((d: Option[]) => { setRemote(d); setActive(0); })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 200);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q, loadUrl, open]);

  const list = useMemo(() => {
    if (loadUrl) return remote;
    const s = q.trim().toLowerCase();
    const src = options ?? [];
    return (s ? src.filter((o) => `${o.label} ${o.sub ?? ""}`.toLowerCase().includes(s)) : src).slice(0, 200);
  }, [q, options, remote, loadUrl]);

  const selected = (options ?? remote).find((o) => o.value === value) ?? (selectedCache?.value === value ? selectedCache : null);

  const pick = (o: Option | null) => {
    if (o) setSelectedCache(o);
    onChange(o?.value ?? null, o ?? undefined);
    setOpen(false);
    setQ("");
  };

  return (
    <div ref={ref} className={cn("relative", className)}>
      {name && <input type="hidden" name={name} value={value ?? ""} />}
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={() => { setOpen((o) => !o); setTimeout(() => inputRef.current?.focus(), 10); }}
        className={cn(inputClass, "flex items-center justify-between gap-2 border-accent-soft text-left font-semibold hover:border-[#7fb3f5]", !selected && "font-normal text-faint")}
      >
        <span className="truncate">{selected ? selected.label : value ? selectedLabel ?? "Selected" : placeholder}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-accent" strokeWidth={3} />
      </button>
      {open && pos && (
        <div style={{ position: "fixed", left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom }}
          className={cn("z-[1000] overflow-hidden rounded-[14px] border-2 border-accent bg-surface shadow-[var(--shadow-pop)] animate-pop-in", pos.up ? "origin-bottom" : "origin-top")}>
          <div className="border-b-2 border-line p-1.5">
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => { setQ(e.target.value); setActive(0); }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)); }
                if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
                if (e.key === "Enter") { e.preventDefault(); if (list[active]) pick(list[active]); }
                if (e.key === "Escape") setOpen(false);
              }}
              placeholder="Type to search…"
              className="bare h-9 w-full rounded-lg bg-subtle px-3 text-sm outline-none placeholder:text-faint"
            />
          </div>
          <ul className="max-h-72 overflow-y-auto p-1.5">
            {loading && <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…</li>}
            {!loading && list.length === 0 && <li className="px-3 py-2 text-sm text-muted">No matches</li>}
            {allowClear && value && !loading && (
              <li><button type="button" onClick={() => pick(null)} className="w-full px-3 py-1.5 text-left text-[13px] text-muted hover:bg-hover">Clear selection</button></li>
            )}
            {!loading && list.map((o, i) => (
              <li key={o.value}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={cn("flex w-full items-start gap-2 rounded-[9px] px-2.5 py-2 text-left text-[13px] font-semibold", i === active && "bg-hover", o.value === value && "text-accent")}
                >
                  <Check className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 text-accent", o.value === value ? "opacity-100" : "opacity-0")} />
                  <span className="min-w-0">
                    <span className={cn("block truncate", o.value === value ? "text-accent" : "text-ink")}>{o.label}</span>
                    {o.sub && <span className="block truncate text-xs font-normal text-muted">{o.sub}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Tabs({ tabs, value, onChange }: { tabs: { value: string; label: ReactNode }[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex gap-1 overflow-x-auto border-b-2 border-line">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          onClick={() => onChange(t.value)}
          className={cn("-mb-[2px] whitespace-nowrap border-b-[3px] px-3.5 py-2.5 text-[13.5px] transition-colors", t.value === value ? "border-accent font-bold text-accent" : "border-transparent font-semibold text-ink hover:text-accent")}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Keeps rarely used filters out of sight until asked for (Hick's law: fewer choices at rest).
 * Opens by itself when one of its filters is already in use, so nothing active is ever hidden.
 */
export function MoreFilters({ params, children }: { params: string[]; children: ReactNode }) {
  const sp = useSearchParams();
  const active = params.filter((p) => sp.get(p)).length;
  const [open, setOpen] = useState(active > 0);
  return (
    <>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open}
        className={cn("inline-flex h-10 items-center gap-1.5 rounded-[var(--radius-control)] border-2 px-3 text-[13px] font-bold transition-colors", open || active ? "border-accent bg-accent-tint text-accent" : "border-line text-ink hover:border-accent-soft")}>
        <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} strokeWidth={2.5} />
        {open ? "Fewer filters" : "More filters"}
        {active > 0 && <span className="num rounded-full bg-accent px-1.5 text-[11px] text-white">{active}</span>}
      </button>
      {open && <div className="flex w-full flex-wrap items-center gap-2 animate-fade-in">{children}</div>}
    </>
  );
}
