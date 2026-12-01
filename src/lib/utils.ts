import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Prisma } from "@prisma/client";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type Numeric = Prisma.Decimal | number | string | null | undefined;

export function num(v: Numeric): number {
  if (v === null || v === undefined || v === "") return 0;
  if (typeof v === "number") return v;
  return Number(v.toString());
}

export function numOrNull(v: Numeric): number | null {
  if (v === null || v === undefined || v === "") return null;
  return num(v);
}

const kgFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const kg3Fmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
const inrFmt = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** Formats a kg value; switches to MT above 10,000 kg when compact. */
export function fmtKg(v: Numeric, opts: { compact?: boolean; precise?: boolean } = {}): string {
  const n = num(v);
  if (opts.compact && Math.abs(n) >= 10000) return `${kgFmt.format(n / 1000)} MT`;
  return `${(opts.precise ? kg3Fmt : kgFmt).format(n)} kg`;
}

export function fmtMt(v: Numeric): string {
  const mt = num(v) / 1000;
  return `${new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(Math.abs(mt) < 0.005 ? 0 : mt)} MT`; // never "-0 MT"
}

export function fmtInr(v: Numeric): string {
  return inrFmt.format(num(v));
}

export function fmtNum(v: Numeric, digits = 2): string {
  if (v === null || v === undefined || v === "") return "—";
  return new Intl.NumberFormat("en-IN", { maximumFractionDigits: digits }).format(num(v));
}

export function fmtMm(v: Numeric): string {
  if (v === null || v === undefined || v === "") return "—";
  return `${fmtNum(v, 3)}`;
}

export function fmtDate(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtDateTime(d: Date | string | null | undefined): string {
  if (!d) return "—";
  const dt = typeof d === "string" ? new Date(d) : d;
  return dt.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function daysSince(d: Date | string): number {
  const dt = typeof d === "string" ? new Date(d) : d;
  return Math.floor((Date.now() - dt.getTime()) / 86400000);
}

export function titleCase(s: string | null | undefined): string {
  if (!s) return "";
  return s.toLowerCase().split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

export function spec(c: { thicknessMm?: Numeric; widthMm?: Numeric; lengthMm?: Numeric }): string {
  const parts: string[] = [];
  if (c.thicknessMm !== null && c.thicknessMm !== undefined) parts.push(`${fmtNum(c.thicknessMm, 3)}`);
  if (c.widthMm !== null && c.widthMm !== undefined) parts.push(`${fmtNum(c.widthMm, 2)}`);
  if (c.lengthMm !== null && c.lengthMm !== undefined) parts.push(`${fmtNum(c.lengthMm, 2)}`);
  return parts.length ? `${parts.join(" × ")} mm` : "—";
}

type Plain<T> = T extends Prisma.Decimal
  ? number
  : T extends bigint
    ? string
    : T extends Date
      ? Date
      : T extends Array<infer U>
        ? Plain<U>[]
        : T extends object
          ? { [K in keyof T]: Plain<T[K]> }
          : T;

/** Makes Prisma results safe to pass to client components (Decimal -> number, BigInt -> string). */
export function plain<T>(v: T): Plain<T> {
  const walk = (x: unknown): unknown => {
    if (x === null || x === undefined) return x;
    if (typeof x === "bigint") return x.toString();
    if (x instanceof Date) return x;
    if (Prisma.Decimal.isDecimal(x)) return Number((x as Prisma.Decimal).toString());
    if (Array.isArray(x)) return x.map(walk);
    if (typeof x === "object") {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(x as Record<string, unknown>)) out[k] = walk(val);
      return out;
    }
    return x;
  };
  return walk(v) as Plain<T>;
}
