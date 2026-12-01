"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home, Boxes, Truck, ClipboardList, Building2, BarChart3, Settings, ChevronsLeft, ChevronsRight, Menu, Search, LogOut, FileUp, X, KeyRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonClass } from "@/components/ui";
import { Logo } from "@/components/logo";
import { logoutAction } from "@/app/auth-actions";
import { CommandPalette } from "./command-palette";
import type { NavGroup } from "@/lib/nav";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  home: Home, boxes: Boxes, truck: Truck, clipboard: ClipboardList, building: Building2, chart: BarChart3, settings: Settings,
};

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/inventory") return pathname === "/inventory";
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Shell({ nav, user, badges, canUploadEwb, children }: { nav: NavGroup[]; user: { name: string; email: string; role: string }; badges: Record<string, number>; canUploadEwb: boolean; children: React.ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("jk.sidebar") === "1"); } catch {}
  }, []);
  useEffect(() => setMobile(false), [pathname]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setSearch(true); }
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { e.preventDefault(); setSearch(true); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      try { localStorage.setItem("jk.sidebar", c ? "0" : "1"); } catch {}
      return !c;
    });
  };

  // Only the category you are in opens its pages: six items at rest, never thirty.
  const activeGroup = nav.find((g) => g.items.some((i) => isActive(pathname, i.href)))?.label ?? nav[0]?.label;

  const sidebar = (isMobile: boolean) => {
    const slim = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        {/* Brand: a navy tile and the company name, under its own rule */}
        <Link href="/" className={cn("flex h-16 shrink-0 items-center gap-3 border-b-2 border-line px-4", slim && "justify-center px-0")}>
          <Logo size={36} />
          {!slim && (
            <div className="min-w-0 leading-tight">
              <div className="truncate text-[15px] font-extrabold">J K Steel</div>
              <div className="-mt-0.5 truncate text-[15px] font-extrabold text-accent">Strips LLP</div>
            </div>
          )}
          {isMobile && <button onClick={(e) => { e.preventDefault(); setMobile(false); }} className="ml-auto rounded-lg p-1.5 hover:bg-subtle" aria-label="Close menu"><X className="h-4 w-4" /></button>}
        </Link>
        <nav className="scroll-fade-y flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3">
          {nav.map((g) => {
            const Icon = ICONS[g.icon] ?? Boxes;
            const open = g.label === activeGroup;
            const single = g.items.length === 1;
            return (
              <div key={g.label} className="mb-1">
                <Link
                  href={g.items[0].href}
                  title={slim ? g.label : undefined}
                  aria-current={open && single ? "page" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl text-[13.5px] transition-colors",
                    slim ? "justify-center px-0 py-2.5" : "px-3 py-2.5",
                    open ? "bg-ink font-bold text-white" : "font-semibold text-ink hover:bg-subtle",
                  )}
                >
                  <Icon className={cn("h-[18px] w-[18px] shrink-0", !open && "text-accent")} />
                  {!slim && <span className="truncate">{g.label}</span>}
                </Link>
                {/* Pages inside the category you are in */}
                {!slim && open && !single && (
                  <div className="mb-2 ml-[22px] mt-1 space-y-0.5 border-l-2 border-line pl-3.5">
                    {g.items.map((it) => {
                      const active = isActive(pathname, it.href);
                      const badge = badges[it.href];
                      return (
                        <Link key={it.href + it.label} href={it.href} aria-current={active ? "page" : undefined}
                          className={cn("flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[12.5px] transition-colors", active ? "font-bold text-accent" : "font-medium text-ink hover:bg-subtle")}>
                          <span className="truncate">{it.label}</span>
                          {!!badge && <span className="num rounded-full bg-accent px-1.5 text-[11px] font-bold text-white">{badge}</span>}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
        {!isMobile && (
          <button onClick={toggle} className="flex h-11 shrink-0 items-center justify-center border-t-2 border-line text-ink hover:bg-subtle" aria-label={slim ? "Expand sidebar" : "Collapse sidebar"}>
            {slim ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen">
      <aside className={cn("no-print sticky top-0 hidden h-screen shrink-0 border-r-2 border-line bg-surface transition-[width] duration-200 ease-[var(--ease-in-out-move)] lg:block", collapsed ? "w-[64px]" : "w-[236px]")}>{sidebar(false)}</aside>
      {mobile && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px]" onClick={() => setMobile(false)} />
          <aside className="relative h-full w-[260px] border-r-2 border-line bg-surface animate-slide-in">{sidebar(true)}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex h-16 items-center gap-3 border-b-2 border-line bg-surface px-4 lg:px-6">
          <button onClick={() => setMobile(true)} className="rounded-lg p-1.5 text-ink hover:bg-subtle lg:hidden" aria-label="Open menu"><Menu className="h-5 w-5" /></button>
          <button onClick={() => setSearch(true)} className="flex h-10 w-full max-w-md items-center gap-2 rounded-[var(--radius-control)] border-2 border-line bg-surface px-3 text-left text-[13.5px] text-faint transition-colors hover:border-accent-soft">
            <Search className="h-4 w-4 text-accent" />
            <span className="flex-1 truncate">Search coils, orders, E-Way Bills, customers…</span>
            <kbd className="hidden rounded-md border-2 border-line px-1.5 text-[11px] font-semibold text-ink sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-3">
            {canUploadEwb && (
              <Link href="/operations/eway-bills?upload=1" className={cn(buttonClass("primary"), "hidden sm:inline-flex")}>
                <FileUp className="h-4 w-4" /> Upload E-Way Bill
              </Link>
            )}
            <span className="hidden whitespace-nowrap text-[13.5px] font-semibold text-ink xl:block">{new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</span>
            <UserMenu user={user} />
          </div>
        </header>
        <main key={pathname} className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-8 lg:px-10 animate-fade-in">{children}</main>
      </div>
      <CommandPalette open={search} onClose={() => setSearch(false)} />
    </div>
  );
}

function UserMenu({ user }: { user: { name: string; email: string; role: string } }) {
  const [open, setOpen] = useState(false);
  const initials = user.name.split(/\s+/).map((p) => p[0]).slice(0, 2).join("").toUpperCase();
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex h-10 items-center gap-2 rounded-xl px-1.5 hover:bg-subtle" aria-label="Account menu">
        <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-line bg-accent-tint text-[12px] font-bold text-accent">{initials}</span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-[13px] font-bold">{user.name}</span>
          <span className="block text-[11.5px] text-muted">{user.role}</span>
        </span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 z-50 mt-2 w-60 origin-top-right rounded-[var(--radius-card)] border-2 border-accent bg-surface p-1.5 shadow-[var(--shadow-pop)] animate-pop-in">
            <div className="border-b-2 border-line px-3 py-2">
              <div className="text-sm font-bold">{user.name}</div>
              <div className="truncate text-xs text-muted">{user.email}</div>
            </div>
            <Link href="/account" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-hover"><KeyRound className="h-4 w-4 text-accent" /> Change password</Link>
            <form action={logoutAction}>
              <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-hover"><LogOut className="h-4 w-4 text-accent" /> Sign out</button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
