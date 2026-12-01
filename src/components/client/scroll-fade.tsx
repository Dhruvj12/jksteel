"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Horizontal scroll container whose edges fade out where more content is hidden,
 * so wide tables signal "there is more to the right" instead of looking cut off.
 */
export function ScrollFade({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.dataset.left = el.scrollLeft > 2 ? "1" : "0";
      el.dataset.right = el.scrollLeft < max - 2 ? "1" : "0";
    };
    update();
    el.addEventListener("scroll", update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", update); ro.disconnect(); };
  }, []);
  return <div ref={ref} data-left="0" data-right="0" className={cn("scroll-fade-x overflow-x-auto", className)}>{children}</div>;
}
