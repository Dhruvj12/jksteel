"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X, Loader2, Check, AlertCircle } from "lucide-react";
import { buttonClass, inputClass, DisabledHint } from "@/components/ui";
import { cn } from "@/lib/utils";

type Result = { ok: true; message?: string; data?: unknown } | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function Modal({ open, onClose, title, description, children, footer, size = "md" }: { open: boolean; onClose: () => void; title: ReactNode; description?: ReactNode; children?: ReactNode; footer?: ReactNode; size?: "sm" | "md" | "lg" | "xl" }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn("m-auto w-[calc(100%-2rem)] rounded-[var(--radius-dialog)] border-2 border-ink bg-surface p-0 text-ink shadow-[var(--shadow-card)]", size === "sm" && "max-w-md", size === "md" && "max-w-lg", size === "lg" && "max-w-3xl", size === "xl" && "max-w-5xl")}
    >
      {open && (
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-start justify-between gap-4 border-b-2 border-line px-6 py-5">
            <div>
              <h3 className="text-[19px] font-extrabold tracking-tight">{title}</h3>
              {description && <p className="mt-1 text-[13.5px] text-ink-2">{description}</p>}
            </div>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink hover:bg-subtle" aria-label="Close"><X className="h-4 w-4" /></button>
          </div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {/* Footer: primary action always right-most, so it is in the same spot in every dialog. */}
          {footer && <div className="flex justify-end gap-2.5 rounded-b-[var(--radius-dialog)] border-t-2 border-line bg-surface px-6 py-4">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

export function Drawer({ open, onClose, title, children, width = "max-w-xl" }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px] animate-fade-in" onClick={onClose} />
      <aside className={cn("relative flex h-full w-full flex-col border-l-2 border-ink bg-surface animate-slide-in", width)}>
        <div className="flex items-center justify-between border-b-2 border-line px-6 py-4">
          <div className="min-w-0 text-[17px] font-extrabold">{title}</div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink hover:bg-subtle" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
}

/**
 * Button that asks for confirmation, then runs a server action.
 * `action` receives the optional reason text. Shows toast feedback and refreshes the page.
 */
export function ConfirmAction({
  action,
  label,
  title,
  description,
  confirmLabel = "Confirm",
  variant = "secondary",
  size = "md",
  tone = "default",
  reason,
  icon,
  redirectTo,
  className,
  disabled,
  disabledReason,
  children,
}: {
  action: (reason?: string) => Promise<Result>;
  label: ReactNode;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "subtle";
  size?: "sm" | "md";
  tone?: "default" | "danger";
  reason?: { label: string; required?: boolean; placeholder?: string };
  icon?: ReactNode;
  redirectTo?: string;
  className?: string;
  disabled?: boolean;
  /** Shown on hover when disabled, so people know what to do to enable it. */
  disabledReason?: string;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const submit = () => {
    if (reason?.required && text.trim().length < 3) { setError("Please enter a reason."); return; }
    setError(null);
    start(async () => {
      const r = await action(text.trim() || undefined);
      if (r.ok) {
        toast.success(r.message ?? "Done");
        setOpen(false);
        setText("");
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      } else {
        setError(r.error);
        toast.error(r.error);
      }
    });
  };
  return (
    <>
      {disabled && disabledReason ? (
        <DisabledHint reason={disabledReason}><button type="button" disabled className={buttonClass(variant, size, className)}>{icon}{label}</button></DisabledHint>
      ) : (
        <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={buttonClass(variant, size, className)}>
          {icon}
          {label}
        </button>
      )}
      <Modal
        open={open}
        onClose={() => !pending && setOpen(false)}
        title={title}
        size="sm"
        footer={
          <>
            {/* Destructive confirmations focus Cancel, so a stray Enter does not delete anything. */}
            <button type="button" autoFocus={tone === "danger"} className={buttonClass("secondary")} onClick={() => setOpen(false)} disabled={pending}>Cancel</button>
            <button type="button" className={buttonClass(tone === "danger" ? "danger" : "primary")} onClick={submit} disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {confirmLabel}
            </button>
          </>
        }
      >
        {description && <div className="text-sm text-ink-2">{description}</div>}
        {children}
        {reason && (
          <label className="mt-4 block">
            <span className="mb-1.5 block text-[12.5px] font-bold text-ink">{reason.label}{reason.required && <span className="text-bad"> *</span>}</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={reason.placeholder} className={cn(inputClass, "h-20 py-2")} />
          </label>
        )}
        {error && <div className="mt-3"><FormError error={error} /></div>}
      </Modal>
    </>
  );
}

/** Small helper hook for client forms that call server actions. */
export function useAction() {
  const [pending, start] = useTransition();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState(false);
  const exec = (fn: () => Promise<Result>, opts: { success?: (r: Result & { ok: true }) => void; redirect?: string | ((data: unknown) => string); refresh?: boolean } = {}) => {
    setError(null);
    setFieldErrors({});
    start(async () => {
      const r = await fn();
      if (r.ok) {
        // Pulse to confirm: the submit button briefly shows a check (see SubmitButton `done`).
        setDone(true);
        setTimeout(() => setDone(false), 1600);
        toast.success(r.message ?? "Saved");
        opts.success?.(r);
        if (opts.redirect) router.push(typeof opts.redirect === "function" ? opts.redirect(r.data) : opts.redirect);
        else if (opts.refresh !== false) router.refresh();
      } else {
        setError(r.error);
        setFieldErrors(r.fieldErrors ?? {});
        toast.error(r.error);
      }
    });
  };
  return { pending, error, fieldErrors, done, exec, setError };
}

export function FormError({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-[var(--radius-control)] border-2 border-bad/40 bg-bad-soft/60 px-4 py-3 text-[13.5px] font-semibold text-bad animate-fade-in">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
      <span className="max-w-[80ch]">{error}</span>
    </div>
  );
}

/**
 * Submit button with progress (spinner while saving) and confirmation (check + pulse after success).
 * Pass `disabledReason` whenever it can be disabled for a reason other than saving.
 */
export function SubmitButton({ pending, done, children, variant = "primary", className, disabled, disabledReason, onClick, type = "submit" }: { pending: boolean; done?: boolean; children: ReactNode; variant?: "primary" | "secondary"; className?: string; disabled?: boolean; disabledReason?: string; onClick?: () => void; type?: "submit" | "button" }) {
  const icon = "absolute inset-0 m-auto h-4 w-4 transition-[opacity,filter,transform] duration-200 ease-[var(--ease-out-strong)]";
  const btn = (
    <button type={type} onClick={onClick} disabled={pending || disabled} aria-busy={pending} className={buttonClass(variant, "md", cn(done && "animate-confirm", className))}>
      {(pending || done) && (
        <span className="relative h-4 w-4">
          <Loader2 className={cn(icon, "animate-spin", pending ? "opacity-100 blur-0" : "scale-75 opacity-0 blur-[3px]")} />
          <Check className={cn(icon, done && !pending ? "scale-100 opacity-100 blur-0" : "scale-75 opacity-0 blur-[3px]")} />
        </span>
      )}
      {children}
    </button>
  );
  return disabled && !pending && disabledReason ? <DisabledHint reason={disabledReason}>{btn}</DisabledHint> : btn;
}
