"use client";

import { useState } from "react";
import { KeyRound, UserPlus, Pencil } from "lucide-react";
import { buttonClass, inputClass, Field, Notice } from "@/components/ui";
import { Modal, useAction, FormError, SubmitButton } from "@/components/client/dialogs";
import { CopyButton } from "@/components/client/copy-button";
import { createUserAction, updateUserAction, resetPasswordAction } from "../actions";

type Role = { value: string; label: string };
type U = { id?: string; name: string; email: string; phone: string; roleId: string; isActive: boolean };

function PasswordReveal({ password, email }: { password: string; email: string }) {
  return (
    <div className="space-y-3">
      <Notice tone="ok" title="Share this temporary password securely">It is shown only once. {email} must choose a new password at first sign-in.</Notice>
      <div className="flex items-center justify-between rounded-[var(--radius-control)] border-2 border-accent bg-accent-tint px-4 py-3">
        <span className="num text-[18px] font-extrabold tracking-wider">{password}</span>
        <CopyButton value={password} label="Copy password" />
      </div>
    </div>
  );
}

/** Create or edit a user. On create, the generated temporary password is shown once. */
export function UserForm({ roles, user }: { roles: Role[]; user?: U }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState<U>(user ?? { name: "", email: "", phone: "", roleId: "", isActive: true });
  const [pw, setPw] = useState<string | null>(null);
  const a = useAction();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    a.exec(() => (user?.id ? updateUserAction(user.id, v) : createUserAction(v)), { success: (r) => { const d = r.data as { tempPassword?: string } | undefined; if (d?.tempPassword) setPw(d.tempPassword); else setOpen(false); } });
  };
  return (
    <>
      <button type="button" onClick={() => { setOpen(true); setPw(null); setV(user ?? { name: "", email: "", phone: "", roleId: "", isActive: true }); }} className={buttonClass(user ? "ghost" : "primary", user ? "sm" : "md")}>
        {user ? <><Pencil className="h-3.5 w-3.5" /> Edit</> : <><UserPlus className="h-4 w-4" /> New user</>}
      </button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} title={pw ? "User created" : user ? `Edit ${user.name}` : "New user"}>
        {pw ? (
          <><PasswordReveal password={pw} email={v.email} /><div className="mt-5 flex justify-end"><button className={buttonClass("primary")} onClick={() => setOpen(false)}>Done</button></div></>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Full name" required error={a.fieldErrors.name}><input value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} className={inputClass} /></Field>
              <Field label="Email (sign-in ID)" required error={a.fieldErrors.email}><input type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} className={inputClass} /></Field>
              <Field label="Phone"><input value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} className={inputClass} /></Field>
              <Field label="Role" required error={a.fieldErrors.roleId} hint="Decides what this person can see and do">
                <select value={v.roleId} onChange={(e) => setV({ ...v, roleId: e.target.value })} className={inputClass}><option value="">Select…</option>{roles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}</select>
              </Field>
            </div>
            {user && <label className="flex items-center gap-2 text-[13.5px] font-semibold"><input type="checkbox" checked={v.isActive} onChange={(e) => setV({ ...v, isActive: e.target.checked })} /> Account active (untick to block sign-in)</label>}
            {!user && <Notice tone="info">A temporary password is generated and shown after saving.</Notice>}
            <FormError error={a.error} />
            <div className="flex justify-end gap-2.5 border-t-2 border-line pt-4">
              <button type="button" className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
              <SubmitButton pending={a.pending} done={a.done}>{user ? "Save" : "Create user"}</SubmitButton>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}

export function ResetPassword({ id, email }: { id: string; email: string }) {
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState<string | null>(null);
  const a = useAction();
  return (
    <>
      <button type="button" className={buttonClass("ghost", "sm")} onClick={() => { setOpen(true); setPw(null); }}><KeyRound className="h-3.5 w-3.5" /> Reset password</button>
      <Modal open={open} onClose={() => !a.pending && setOpen(false)} title="Reset password" size="sm"
        footer={pw ? <button className={buttonClass("primary")} onClick={() => setOpen(false)}>Done</button> : <>
          <button type="button" autoFocus className={buttonClass("ghost")} onClick={() => setOpen(false)}>Cancel</button>
          <SubmitButton type="button" pending={a.pending} onClick={() => a.exec(() => resetPasswordAction(id), { success: (r) => setPw((r.data as { tempPassword: string }).tempPassword) })}>Reset password</SubmitButton>
        </>}>
        {pw ? <PasswordReveal password={pw} email={email} /> : <p className="text-[13.5px]">{email} will be signed out everywhere and must set a new password with the temporary one you are given.</p>}
        <div className="mt-3"><FormError error={a.error} /></div>
      </Modal>
    </>
  );
}
