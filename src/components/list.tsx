import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type SP = Record<string, string | string[] | undefined>;

export function listParams(sp: SP, defaults: { sort?: string; dir?: "asc" | "desc"; pageSize?: number } = {}) {
  const get = (k: string) => {
    const v = sp[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() || undefined;
  };
  const page = Math.max(1, Number(get("page") ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(10, Number(get("size") ?? defaults.pageSize ?? 25) || 25));
  return {
    get,
    q: get("q"),
    page,
    pageSize,
    skip: (page - 1) * pageSize,
    sort: get("sort") ?? defaults.sort,
    dir: (get("dir") === "asc" ? "asc" : get("dir") === "desc" ? "desc" : defaults.dir ?? "desc") as "asc" | "desc",
    num: (k: string) => {
      const v = get(k);
      return v !== undefined && v !== "" && isFinite(Number(v)) ? Number(v) : undefined;
    },
  };
}

export function hrefWith(path: string, sp: SP, patch: Record<string, string | number | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val !== undefined && val !== "") p.set(k, val);
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === null || v === undefined || v === "") p.delete(k);
    else p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}

export function SortHeader({ path, sp, field, children, align, current, dir }: { path: string; sp: SP; field: string; children: React.ReactNode; align?: "right"; current?: string; dir?: string }) {
  const active = current === field;
  const nextDir = active && dir === "desc" ? "asc" : "desc";
  return (
    <th aria-sort={active ? (dir === "desc" ? "descending" : "ascending") : undefined} className={cn("whitespace-nowrap px-3 py-3 font-bold first:pl-6 last:pr-6", align === "right" && "text-right")}>
      <Link href={hrefWith(path, sp, { sort: field, dir: nextDir, page: null })} className={cn("-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-hover hover:text-ink", active && "text-accent")} scroll={false}>
        {children}
        {active && (dir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUp className="h-3 w-3" />)}
      </Link>
    </th>
  );
}

export function Pagination({ path, sp, page, pageSize, total }: { path: string; sp: SP; page: number; pageSize: number; total: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex items-center justify-between gap-3 border-t-2 border-line px-6 py-3 text-[13px] font-medium text-ink">
      <span className="num">
        {from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")} of {total.toLocaleString("en-IN")}
      </span>
      <div className="flex items-center gap-1">
        <PageLink href={page > 1 ? hrefWith(path, sp, { page: page - 1 }) : null} label="Previous"><ChevronLeft className="h-4 w-4" /></PageLink>
        <span className="num px-2 font-bold">Page {page} of {pages}</span>
        <PageLink href={page < pages ? hrefWith(path, sp, { page: page + 1 }) : null} label="Next"><ChevronRight className="h-4 w-4" /></PageLink>
      </div>
    </div>
  );
}

function PageLink({ href, children, label }: { href: string | null; children: React.ReactNode; label: string }) {
  if (!href) return <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-line/60 text-faint/60" aria-disabled title={label === "Next" ? "This is the last page" : "This is the first page"}>{children}</span>;
  return <Link href={href} aria-label={label} scroll={false} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-line text-ink hover:border-accent hover:text-accent">{children}</Link>;
}

/**
 * Toolbar row above a table: search + filters on the left, result count and extras on the right.
 * Sticky below the app header so filters stay reachable on long lists.
 */
export function Toolbar({ children, right, count, noun = "result" }: { children: React.ReactNode; right?: React.ReactNode; count?: number; noun?: string }) {
  return (
    <div className="sticky top-16 z-20 flex flex-col gap-2.5 rounded-t-[14px] border-b-2 border-line bg-surface px-6 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-2">{children}</div>
      {(right || count !== undefined) && (
        <div className="flex flex-wrap items-center gap-2">
          {count !== undefined && <span className="num whitespace-nowrap text-[13px] text-ink" aria-live="polite"><span className="font-bold text-ink">{count.toLocaleString("en-IN")}</span> {noun}{count === 1 ? "" : "s"}</span>}
          {right}
        </div>
      )}
    </div>
  );
}
