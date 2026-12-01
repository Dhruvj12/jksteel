"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { changePasswordAction } from "@/app/auth-actions";
import { buttonClass, inputClass } from "@/components/ui";
import { Logo } from "@/components/logo";

export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const [state, action, pending] = useActionState(changePasswordAction, {});
  const router = useRouter();
  useEffect(() => {
    if (state?.ok) {
      toast.success("Password changed");
      onDone?.();
      router.refresh();
    }
  }, [state, router, onDone]);
  return (
    <form action={action} className="space-y-4">
      {[
        ["current", "Current password", "current-password"],
        ["next", "New password", "new-password"],
        ["confirm", "Confirm new password", "new-password"],
      ].map(([n, l, ac]) => (
        <label key={n} className="block">
          <span className="mb-1.5 block text-[12.5px] font-bold text-ink">{l}</span>
          <input name={n} type="password" autoComplete={ac} required className={inputClass} />
        </label>
      ))}
      <p className="text-xs text-muted">At least 10 characters, with letters and numbers. Changing your password signs out your other sessions.</p>
      {state?.error && <p className="rounded-[var(--radius-control)] border-2 border-bad/40 bg-bad-soft/60 px-4 py-3 text-[13.5px] font-semibold text-bad">{state.error}</p>}
      <button disabled={pending} className={buttonClass("primary", "md", "w-full")}>{pending && <Loader2 className="h-4 w-4 animate-spin" />}Update password</button>
    </form>
  );
}

export function ChangePasswordScreen({ name, forced }: { name: string; forced?: boolean }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-[400px]">
        <div className="mb-6 flex items-center gap-3"><Logo size={32} /><span className="font-semibold">J K Steel Strips LLP</span></div>
        <div className="rounded-[var(--radius-card)] border-2 border-ink bg-surface p-7 shadow-[var(--shadow-card)]">
          <h1 className="text-lg font-semibold">Welcome, {name}</h1>
          {forced && <p className="mb-5 mt-1 text-sm text-muted">Please set a new password before continuing.</p>}
          <ChangePasswordForm />
        </div>
      </div>
    </main>
  );
}
