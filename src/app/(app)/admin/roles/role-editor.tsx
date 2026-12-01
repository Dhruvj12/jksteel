"use client";

import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { buttonClass, inputClass, Field } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { cn } from "@/lib/utils";
import { saveRoleAction } from "../actions";

type Group = { module: string; permissions: { key: string; label: string }[] };

/** Role editor: permissions grouped by module, with "all in module" toggles. */
export function RoleEditor({ groups, role, locked }: { groups: Group[]; role?: { id: string; name: string; description: string | null; permissions: string[] }; locked?: boolean }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(role?.name ?? "");
  const [desc, setDesc] = useState(role?.description ?? "");
  const [perms, setPerms] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const a = useAction();
  const toggle = (k: string) => setPerms((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const toggleGroup = (g: Group, on: boolean) => setPerms((s) => { const n = new Set(s); g.permissions.forEach((p) => (on ? n.add(p.key) : n.delete(p.key))); return n; });
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonClass(role ? "secondary" : "primary", role ? "sm" : "md")}>
        {role ? <><Pencil className="h-3.5 w-3.5" /> {locked ? "View" : "Edit"}</> : <><Plus className="h-4 w-4" /> New role</>}
      </button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} size="xl" title={role ? role.name : "New role"} description={locked ? "The Super Admin role always has every permission." : `${perms.size} permission(s) selected`}
        footer={!locked && <>
          <button type="button" className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          <SubmitButton type="button" pending={a.pending} done={a.done} onClick={() => a.exec(() => saveRoleAction({ name, description: desc, permissions: [...perms] }, role?.id), { success: () => setOpen(false) })}>Save role</SubmitButton>
        </>}>
        <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Role name" required error={a.fieldErrors.name}><input value={name} disabled={locked} onChange={(e) => setName(e.target.value)} className={inputClass} /></Field>
          <Field label="Description"><input value={desc} disabled={locked} onChange={(e) => setDesc(e.target.value)} className={inputClass} placeholder="What this role is for" /></Field>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {groups.map((g) => {
            const all = g.permissions.every((p) => perms.has(p.key));
            const some = g.permissions.some((p) => perms.has(p.key));
            return (
              <fieldset key={g.module} className="rounded-[var(--radius-control)] border-2 border-line p-4">
                <legend className="px-1"><label className="flex items-center gap-2 text-[13.5px] font-extrabold">
                  <input type="checkbox" disabled={locked} checked={all} ref={(el) => { if (el) el.indeterminate = some && !all; }} onChange={(e) => toggleGroup(g, e.target.checked)} /> {g.module}
                </label></legend>
                <div className="space-y-1.5">
                  {g.permissions.map((p) => (
                    <label key={p.key} className={cn("flex items-start gap-2 rounded-lg px-1.5 py-1 text-[13px]", !locked && "cursor-pointer hover:bg-hover")}>
                      <input type="checkbox" className="mt-0.5" disabled={locked} checked={perms.has(p.key)} onChange={() => toggle(p.key)} />
                      <span>{p.label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
        <div className="mt-4"><FormError error={a.error} /></div>
      </Modal>
    </>
  );
}
