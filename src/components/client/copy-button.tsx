"use client";

import { useState } from "react";
import { Copy, Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Copies a value (e.g. a Coil ID). The icon crossfades with a blur into a check to confirm. */
export function CopyButton({ value, label = "Copy", className }: { value: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1400);
    } catch {}
  };
  const icon = "absolute inset-0 m-auto h-3.5 w-3.5 transition-[opacity,filter,transform] duration-200 ease-[var(--ease-out-strong)]";
  return (
    <button type="button" onClick={copy} aria-label={done ? "Copied" : `${label} ${value}`} title={done ? "Copied" : label}
      className={cn("relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-subtle hover:text-accent active:translate-y-px", className)}>
      <Copy className={cn(icon, done ? "scale-75 opacity-0 blur-[3px]" : "scale-100 opacity-100 blur-0")} />
      <Check className={cn(icon, "text-ok", done ? "scale-100 opacity-100 blur-0" : "scale-75 opacity-0 blur-[3px]")} />
    </button>
  );
}
