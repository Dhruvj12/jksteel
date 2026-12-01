import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "./login-form";
import { Logo } from "@/components/logo";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  if (await getCurrentUser()) redirect("/");
  const { next } = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-[380px]">
        <div className="mb-8 flex items-center gap-3">
          <Logo />
          <div>
            <div className="text-[17px] font-extrabold leading-tight">J K Steel <span className="text-accent">Strips LLP</span></div>
            <div className="text-[13px] font-medium text-ink">Inventory &amp; Operations</div>
          </div>
        </div>
        <div className="rounded-[var(--radius-card)] border-2 border-ink bg-surface p-7 shadow-[var(--shadow-card)]">
          <h1 className="text-[26px] font-extrabold tracking-tight">Sign in</h1>
          <p className="mb-6 mt-1 text-[14px] text-ink-2">Use the account your administrator created for you.</p>
          <LoginForm next={next ?? "/"} />
        </div>
        <p className="mt-7 text-center text-[12px] text-muted">Authorised personnel only. All activity is logged.</p>
      </div>
    </main>
  );
}
