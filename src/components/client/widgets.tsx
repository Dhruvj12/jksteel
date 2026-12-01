"use client";

import { useEffect, useState, type ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { buttonClass } from "@/components/ui";
import { Modal } from "./dialogs";

/** Lets each user hide/show dashboard widgets (stored per browser). */
export function WidgetBoard({ widgets }: { widgets: { id: string; title: string; node: ReactNode; className?: string }[] }) {
  const [hidden, setHidden] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    try { setHidden(JSON.parse(localStorage.getItem("jk.dashboard.hidden") ?? "[]")); } catch {}
  }, []);
  const toggle = (id: string) => {
    setHidden((h) => {
      const next = h.includes(id) ? h.filter((x) => x !== id) : [...h, id];
      try { localStorage.setItem("jk.dashboard.hidden", JSON.stringify(next)); } catch {}
      return next;
    });
  };
  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {widgets.filter((w) => !hidden.includes(w.id)).map((w) => (
          <div key={w.id} className={w.className ?? "xl:col-span-6"}>{w.node}</div>
        ))}
      </div>
      <div className="mt-6 flex justify-center">
        <button type="button" onClick={() => setOpen(true)} className={buttonClass("ghost", "sm")}><SlidersHorizontal className="h-3.5 w-3.5" /> Customize dashboard</button>
      </div>
      <Modal open={open} onClose={() => setOpen(false)} title="Customize dashboard" description="Choose which widgets you see. Saved on this device." size="sm">
        <ul className="space-y-1">
          {widgets.map((w) => (
            <li key={w.id}>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm hover:bg-hover">
                <input type="checkbox" checked={!hidden.includes(w.id)} onChange={() => toggle(w.id)} className="h-4 w-4 accent-[#053874]" />
                {w.title}
              </label>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
