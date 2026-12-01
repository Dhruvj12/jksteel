"use client";

import { useActionState } from "react";
import { Loader2 } from "lucide-react";
import { loginAction } from "../auth-actions";
import { buttonClass, inputClass } from "@/components/ui";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(loginAction, {});
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next} />
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-bold text-ink">Email</span>
        <input name="email" type="email" autoComplete="username" required autoFocus className={inputClass} />
      </label>
      <label className="block">
        <span className="mb-1.5 block text-[12.5px] font-bold text-ink">Password</span>
        <input name="password" type="password" autoComplete="current-password" required className={inputClass} />
      </label>
      {state?.error && <p className="rounded-[var(--radius-control)] border-2 border-bad/40 bg-bad-soft/60 px-4 py-3 text-[13.5px] font-semibold text-bad">{state.error}</p>}
      <button type="submit" disabled={pending} className={buttonClass("primary", "md", "w-full")}>
        {pending && <Loader2 className="h-4 w-4 animate-spin" />}
        Sign in
      </button>
    </form>
  );
}
