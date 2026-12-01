"use client";

import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/utils";

/**
 * Table row that opens its record when clicked anywhere (bigger target than the ID link, per Fitts's law).
 * Clicks on links, buttons, inputs or selected text inside the row keep their own behaviour.
 * Ctrl/Cmd/middle-click opens in a new tab like a normal link.
 */
export function RowLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  const router = useRouter();
  const open = (e: React.MouseEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("a,button,input,select,textarea,label,[role=menu]")) return;
    if (window.getSelection()?.toString()) return;
    if (e.ctrlKey || e.metaKey || e.button === 1) window.open(href, "_blank");
    else router.push(href);
  };
  return (
    <tr onClick={open} onAuxClick={(e) => e.button === 1 && open(e)} onMouseEnter={() => router.prefetch(href)}
      className={cn("cursor-pointer border-b border-line last:border-0 hover:bg-hover", className)}>
      {children}
    </tr>
  );
}
