// Server-safe UI primitives (no hooks). Client-side interactive pieces live in components/client/.
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ScrollFade } from "./client/scroll-fade";

// ----------------------------------------------------------------------------
// Buttons
// ----------------------------------------------------------------------------

type Variant = "primary" | "secondary" | "ghost" | "danger" | "subtle";
type Size = "sm" | "md";

export function buttonClass(variant: Variant = "secondary", size: Size = "md", extra?: string) {
  return cn(
    // Tactile (BSS): raised on a lip, lifts 1px on hover, presses down onto the lip on click. No bounce.
    "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] font-bold whitespace-nowrap select-none transition-[background-color,border-color,color,transform,box-shadow] duration-150 ease-[var(--ease-out-strong)] disabled:opacity-40 disabled:pointer-events-none disabled:shadow-none",
    size === "sm" ? "h-8 px-3 text-[12.5px]" : "h-10 px-4 text-[13px]",
    variant === "primary" && "bg-accent text-white shadow-[var(--shadow-lip-deep)] hover:-translate-y-px hover:bg-accent-hover active:translate-y-0.5 active:shadow-none",
    variant === "secondary" && "border-2 border-ink bg-surface text-ink shadow-[var(--shadow-lip-ink)] hover:-translate-y-px active:translate-y-0.5 active:shadow-none",
    variant === "ghost" && "font-semibold text-ink hover:bg-subtle active:bg-hover",
    variant === "subtle" && "border-2 border-line bg-surface font-semibold text-ink hover:border-accent-soft hover:bg-hover",
    variant === "danger" && "border-2 border-bad bg-surface text-bad shadow-[0_3px_0_0_var(--color-bad)] hover:-translate-y-px hover:bg-bad-soft active:translate-y-0.5 active:shadow-none",
    extra,
  );
}

/**
 * `disabledReason` explains WHY a button is disabled (shown on hover/focus and to screen readers).
 * A disabled button with no explanation is a dead end.
 */
export function Button({ variant, size, className, disabledReason, ...p }: ComponentProps<"button"> & { variant?: Variant; size?: Size; disabledReason?: string }) {
  const btn = <button {...p} className={buttonClass(variant, size, className)} />;
  return p.disabled && disabledReason ? <DisabledHint reason={disabledReason}>{btn}</DisabledHint> : btn;
}

/** Wraps a disabled control so its reason is discoverable (disabled elements do not fire hover events). */
export function DisabledHint({ reason, children, className }: { reason: string; children: ReactNode; className?: string }) {
  return (
    <span className={cn("group/dh relative inline-flex cursor-not-allowed", className)} tabIndex={0} title={reason} aria-label={reason}>
      {children}
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 w-max max-w-[260px] -translate-x-1/2 origin-bottom scale-95 rounded-md bg-ink px-2.5 py-1.5 text-center text-xs font-normal leading-snug text-white opacity-0 shadow-[var(--shadow-pop)] transition-[opacity,transform] duration-150 ease-[var(--ease-out-strong)] group-hover/dh:scale-100 group-hover/dh:opacity-100 group-focus/dh:scale-100 group-focus/dh:opacity-100">
        {reason}
      </span>
    </span>
  );
}

export function LinkButton({ variant, size, className, ...p }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link {...p} className={buttonClass(variant, size, className)} />;
}

// ----------------------------------------------------------------------------
// Layout
// ----------------------------------------------------------------------------

export function PageHeader({ title, description, actions, breadcrumb }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; breadcrumb?: { label: string; href?: string }[] }) {
  return (
    <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {breadcrumb && (
          <nav className="mb-2 flex flex-wrap items-center gap-1 text-[12.5px] font-medium text-muted">
            {breadcrumb.map((b, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <span className="text-faint">›</span>}
                {b.href ? <Link href={b.href} className="hover:text-accent hover:underline">{b.label}</Link> : <span className="font-bold text-ink">{b.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-[30px] font-extrabold leading-[1.1] tracking-tight text-ink">{title}</h1>
        {description && <p className="mt-1.5 max-w-[70ch] text-[14px] text-ink-2">{description}</p>}
      </div>
      {/* Primary action always in the same spot: right-most in the header. */}
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...p }: ComponentProps<"div">) {
  return <div {...p} className={cn("rounded-[var(--radius-card)] border-2 border-ink bg-surface shadow-[var(--shadow-card)]", className)}>{children}</div>;
}

export function CardHeader({ title, description, actions, className }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 border-b-2 border-line px-6 pb-4 pt-5", className)}>
      <div className="min-w-0">
        <h2 className="text-[17px] font-bold tracking-tight text-ink">{title}</h2>
        {description && <p className="mt-0.5 text-[13px] text-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

export function CardBody({ className, ...p }: ComponentProps<"div">) {
  return <div {...p} className={cn("p-6", className)} />;
}

export function Grid({ className, ...p }: ComponentProps<"div">) {
  return <div {...p} className={cn("grid gap-4", className)} />;
}

// ----------------------------------------------------------------------------
// Data display
// ----------------------------------------------------------------------------

export type Tone = "neutral" | "ok" | "warn" | "bad" | "info" | "accent" | "violet";

export function Badge({ tone = "neutral", children, className, dot }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11.5px] font-semibold leading-4 whitespace-nowrap",
        tone === "neutral" && "bg-subtle text-ink-2",
        tone === "ok" && "bg-ok-soft text-ok",
        tone === "warn" && "bg-warn-soft text-warn",
        tone === "bad" && "bg-bad-soft text-bad",
        tone === "info" && "bg-info-soft text-info",
        tone === "accent" && "bg-accent-tint text-accent ring-1 ring-inset ring-accent-soft",
        tone === "violet" && "bg-violet-soft text-violet",
        className,
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />}
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, Tone> = {
  // coils
  AVAILABLE: "ok", RESERVED: "info", IN_PROCESSING: "violet", PARTIALLY_CONSUMED: "accent", IN_TRANSIT: "violet",
  DISPATCHED: "neutral", CONSUMED: "neutral", QUARANTINED: "bad", QUALITY_HOLD: "warn", DAMAGED: "bad", RETURNED: "warn", ARCHIVED: "neutral",
  // quality
  OK: "ok", PENDING_INSPECTION: "warn", HOLD: "warn", REJECTED: "bad",
  // docs
  DRAFT: "neutral", CONFIRMED: "ok", CANCELLED: "neutral", READY: "info", PENDING_APPROVAL: "warn", APPROVED: "info", ORDERED: "info",
  PARTIALLY_RECEIVED: "accent", RECEIVED: "ok", PENDING_ALLOCATION: "warn", PARTIALLY_ALLOCATED: "accent", ALLOCATED: "info",
  PARTIALLY_DISPATCHED: "accent", COMPLETED: "ok", IN_PROGRESS: "violet", REQUESTED: "warn", PENDING: "warn",
  ACTIVE: "info", RELEASED: "neutral", INACTIVE: "neutral", INSPECTED: "ok",
  // e-way bills
  UPLOADED: "neutral", EXTRACTION_FAILED: "bad", PENDING_VERIFICATION: "warn", MATCHED: "ok", MISMATCHED: "bad", DUPLICATE: "bad",
};

export function StatusBadge({ status, className }: { status: string | null | undefined; className?: string }) {
  if (!status) return <span className="text-faint">—</span>;
  const label = status.toLowerCase().replace(/_/g, " ");
  return <Badge tone={STATUS_TONES[status] ?? "neutral"} dot className={className}>{label.charAt(0).toUpperCase() + label.slice(1)}</Badge>;
}

export function KV({ items, cols = 2 }: { items: [ReactNode, ReactNode][]; cols?: 1 | 2 | 3 | 4 }) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-3", cols === 1 && "grid-cols-1", cols === 2 && "grid-cols-1 sm:grid-cols-2", cols === 3 && "grid-cols-2 lg:grid-cols-3", cols === 4 && "grid-cols-2 lg:grid-cols-4")}>
      {items.map(([k, v], i) => (
        <div key={i} className="min-w-0">
          <dt className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">{k}</dt>
          <dd className="mt-1 break-words text-[14px] font-medium text-ink">{v === null || v === undefined || v === "" ? <span className="text-faint">—</span> : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stat({ label, value, sub, href, tone }: { label: string; value: ReactNode; sub?: ReactNode; href?: string; tone?: Tone }) {
  const inner = (
    <>
      <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-ink">
        {tone && <span className={cn("h-1.5 w-1.5 rounded-full", tone === "ok" && "bg-ok", tone === "warn" && "bg-warn", tone === "bad" && "bg-bad", tone === "info" && "bg-info", tone === "accent" && "bg-accent", tone === "violet" && "bg-violet", tone === "neutral" && "bg-faint")} />}
        {label}
      </div>
      <div className="num mt-2 text-[26px] font-extrabold leading-none tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-1.5 text-[12.5px] text-muted">{sub}</div>}
    </>
  );
  const cls = "block rounded-[var(--radius-card)] border-2 border-ink bg-surface p-5 shadow-[var(--shadow-card)] transition-transform duration-150";
  return href ? <Link href={href} className={cn(cls, "hover:-translate-y-px")}>{inner}</Link> : <div className={cls}>{inner}</div>;
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      {icon && <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-accent-tint text-accent">{icon}</div>}
      <p className="text-[15px] font-bold text-ink">{title}</p>
      {description && <p className="mt-1 max-w-[46ch] text-sm text-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Notice({ tone = "info", title, children, className }: { tone?: Tone; title?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "rounded-[var(--radius-control)] border-2 px-4 py-3 text-[13.5px]",
        tone === "info" && "border-accent-soft bg-accent-tint text-ink",
        tone === "warn" && "border-warn/30 bg-warn-soft/60 text-ink",
        tone === "bad" && "border-bad/30 bg-bad-soft/60 text-ink",
        tone === "ok" && "border-ok/30 bg-ok-soft/60 text-ink",
        tone === "neutral" && "border-line bg-subtle text-ink",
        className,
      )}
    >
      {title && <div className="font-bold text-ink">{title}</div>}
      {children && <div className={cn("max-w-[80ch]", title && "mt-0.5")}>{children}</div>}
    </div>
  );
}

export function DemoTag() {
  return <Badge tone="violet" className="uppercase tracking-wide">Demo</Badge>;
}

// ----------------------------------------------------------------------------
// Tables
// ----------------------------------------------------------------------------

export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ScrollFade className={className}>
      <table className="w-full border-collapse text-sm">{children}</table>
    </ScrollFade>
  );
}
export function THead({ children }: { children: ReactNode }) {
  return <thead className="border-b-2 border-line bg-surface text-left text-[11px] font-bold uppercase tracking-[0.08em] text-ink">{children}</thead>;
}
export function TH({ children, className, align }: { children?: ReactNode; className?: string; align?: "right" | "center" }) {
  return <th className={cn("whitespace-nowrap px-3 py-3 font-bold first:pl-6 last:pr-6", align === "right" && "text-right", align === "center" && "text-center", className)}>{children}</th>;
}
export function TR({ children, className, ...p }: ComponentProps<"tr">) {
  return <tr {...p} className={cn("border-b border-line last:border-0 hover:bg-hover", className)}>{children}</tr>;
}
export function TD({ children, className, align, mono }: { children?: ReactNode; className?: string; align?: "right" | "center"; mono?: boolean }) {
  return <td className={cn("px-3 py-3 align-middle text-[13.5px] first:pl-6 last:pr-6", align === "right" && "num text-right", align === "center" && "text-center", mono && "num font-semibold", className)}>{children}</td>;
}

// ----------------------------------------------------------------------------
// Forms (uncontrolled, server-safe)
// ----------------------------------------------------------------------------

export const inputClass =
  "h-10 w-full rounded-[var(--radius-control)] border-2 border-line bg-surface px-3 text-[13.5px] font-medium text-ink placeholder:font-normal placeholder:text-faint transition-colors hover:border-line-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15 disabled:bg-subtle disabled:text-muted";

export function Input({ className, ...p }: ComponentProps<"input">) {
  return <input {...p} className={cn(inputClass, className)} />;
}
export function Textarea({ className, ...p }: ComponentProps<"textarea">) {
  return <textarea {...p} className={cn(inputClass, "h-auto min-h-[72px] py-2", className)} />;
}
export function Select({ className, children, ...p }: ComponentProps<"select">) {
  return (
    <select {...p} className={cn(inputClass, "appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2212%22 height=%2212%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%236e6d68%22 stroke-width=%222%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:12px] bg-[right_10px_center] bg-no-repeat pr-8", className)}>
      {children}
    </select>
  );
}
export function Field({ label, hint, error, required, children, className }: { label: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[12.5px] font-bold text-ink">
        {label}
        {required && <span className="ml-0.5 text-bad">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1 block text-[12px] text-muted">{hint}</span>}
      {error && <span className="mt-1 block text-[12px] font-semibold text-bad">{error}</span>}
    </label>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-[var(--radius-inner)] bg-subtle", className)} />;
}

export function Weight({ kg, compact, className }: { kg: number | null | undefined; compact?: boolean; className?: string }) {
  if (kg === null || kg === undefined) return <span className="text-faint">—</span>;
  const n = Number(kg);
  if (compact && Math.abs(n) >= 10000) return <span className={cn("num", className)}>{(n / 1000).toLocaleString("en-IN", { maximumFractionDigits: 2 })} <span className="text-muted">MT</span></span>;
  return <span className={cn("num", className)}>{n.toLocaleString("en-IN", { maximumFractionDigits: 1 })} <span className="text-muted">kg</span></span>;
}

// ----------------------------------------------------------------------------
// Progress through a document lifecycle (e.g. Draft → Approved → Received)
// ----------------------------------------------------------------------------

export function StatusStepper({ steps, current, cancelled, className }: { steps: { key: string | string[]; label: string }[]; current: string; cancelled?: boolean; className?: string }) {
  const idx = steps.findIndex((s) => (Array.isArray(s.key) ? s.key.includes(current) : s.key === current));
  return (
    <ol className={cn("flex flex-wrap items-center gap-y-2 text-[12.5px]", className)} aria-label="Progress">
      {steps.map((s, i) => {
        const done = !cancelled && i < idx;
        const here = !cancelled && i === idx;
        return (
          <li key={s.label} className="flex items-center" aria-current={here ? "step" : undefined}>
            <span className={cn("flex items-center gap-1.5 rounded-full px-2.5 py-1", here && "bg-accent-tint font-bold text-accent ring-2 ring-inset ring-accent-soft", done && "font-semibold text-ok", !done && !here && "text-muted")}>
              <span className={cn("flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-semibold num", here && "border-accent bg-accent text-white", done && "border-ok bg-ok text-white", !done && !here && "border-line-strong")}>
                {done ? "✓" : i + 1}
              </span>
              {s.label}
            </span>
            {i < steps.length - 1 && <span className={cn("mx-1 h-px w-5 sm:w-8", done ? "bg-ok/50" : "bg-line-strong")} />}
          </li>
        );
      })}
      {cancelled && <li className="ml-2"><Badge tone="bad" dot>Cancelled</Badge></li>}
    </ol>
  );
}

/**
 * A row of KPIs drawn as ONE outlined panel (BSS style) instead of many small boxes:
 * the figures read as a single summary, and the page stays light.
 * Use as the className of the grid that holds <Stat> tiles.
 */
export const STAT_GROUP =
  "mb-6 grid grid-cols-2 gap-x-2 gap-y-1 rounded-[var(--radius-card)] border-2 border-ink bg-surface p-2 shadow-[var(--shadow-card)] [&>*]:!rounded-xl [&>*]:!border-0 [&>*]:!shadow-none [&>*]:!translate-y-0 [&>a:hover]:!bg-hover";
