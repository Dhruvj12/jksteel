// Server-safe bar visualisations (no client JS). Validated palette, light mode.
import Link from "next/link";

// Theme palette: navy, light-blue (darkened for contrast on white), black, grey.
export const SERIES = ["#053874", "#5b9ae8", "#111111", "#9aa3ad"];

const fmt = (kg: number) => (Math.abs(kg) >= 10000 ? `${(kg / 1000).toLocaleString("en-IN", { maximumFractionDigits: 1 })} MT` : `${kg.toLocaleString("en-IN", { maximumFractionDigits: 0 })} kg`);

/** Horizontal ranked bar list — single series, each row drills into the filtered records. */
export function BarList({ data, hrefFor, empty = "No stock yet", color = SERIES[0] }: { data: { key: string; label: string; kg: number; coils?: number }[]; hrefFor?: (key: string) => string; empty?: string; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.kg));
  if (!data.length) return <p className="px-1 py-6 text-center text-sm text-muted">{empty}</p>;
  return (
    <ul className="space-y-1">
      {data.map((d) => {
        const row = (
          <div className="group relative flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-hover" title={`${d.label}: ${fmt(d.kg)}${d.coils !== undefined ? ` · ${d.coils} coils` : ""}`}>
            <div className="w-[38%] min-w-0 truncate text-[13px] font-medium text-ink">{d.label}</div>
            <div className="relative h-[10px] flex-1 overflow-hidden rounded-full bg-subtle">
              <div className="absolute inset-y-0 left-0 rounded-full transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(1.5, (d.kg / max) * 100)}%`, background: color }} />
            </div>
            <div className="num w-[92px] shrink-0 text-right text-[12.5px] font-bold text-ink">{fmt(d.kg)}</div>
          </div>
        );
        return <li key={d.key}>{hrefFor ? <Link href={hrefFor(d.key)}>{row}</Link> : row}</li>;
      })}
    </ul>
  );
}

/** Segmented bar of stock states with a legend (identity never colour-alone). */
export function StateBar({ parts }: { parts: { label: string; kg: number; color: string; href?: string }[] }) {
  const total = parts.reduce((s, p) => s + p.kg, 0);
  return (
    <div>
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full bg-subtle">
        {total > 0 && parts.filter((p) => p.kg > 0).map((p) => (
          <div key={p.label} title={`${p.label}: ${fmt(p.kg)} (${((p.kg / total) * 100).toFixed(1)}%)`} style={{ width: `${(p.kg / total) * 100}%`, background: p.color }} />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
        {parts.map((p) => {
          const inner = (
            <span className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
              <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: p.color }} />
              {p.label}
              <span className="num text-muted">{fmt(p.kg)}</span>
            </span>
          );
          return <li key={p.label}>{p.href ? <Link href={p.href} className="hover:underline">{inner}</Link> : inner}</li>;
        })}
      </ul>
    </div>
  );
}

