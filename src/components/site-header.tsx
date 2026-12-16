"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Menu as MenuIcon, X, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/status";

const GUEST_LINKS = [
  { href: "/menu", label: "Menu" },
  { href: "/reserve", label: "Reserve" },
  { href: "/track", label: "Track" },
];

const OPS_LINKS = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/kitchen", label: "Kitchen" },
  { href: "/staff", label: "Staff" },
  { href: "/agents", label: "Agents" },
  { href: "/manage", label: "Manage" },
];

function isActive(pathname: string, href: string): boolean {
  if (href === "/track") return pathname.startsWith("/track");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  // Close the mobile menu on navigation. Next 15's react-hooks rule bans the
  // old reset-in-effect shape, so this uses the React-endorsed
  // "adjust state during render from a previous render" pattern instead.
  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    setOpen(false);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const linkCls = (href: string) =>
    cn(
      "rounded-full px-3 py-1.5 text-sm transition-colors",
      isActive(pathname, href)
        ? "bg-stone-900 text-white"
        : "text-stone-600 hover:bg-stone-200/70 hover:text-stone-900",
    );

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2 font-semibold tracking-tight text-stone-900"
          aria-label="Agentic Restaurant OS home"
        >
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-stone-900 text-white">
            <UtensilsCrossed className="h-4 w-4" aria-hidden />
          </span>
          <span className="truncate">Agentic Restaurant OS</span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
          {GUEST_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={linkCls(l.href)}>
              {l.label}
            </Link>
          ))}
          <span className="mx-1 h-5 w-px bg-stone-300" aria-hidden />
          {OPS_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={linkCls(l.href)}>
              {l.label}
            </Link>
          ))}
        </nav>

        <button
          type="button"
          className="grid h-10 w-10 place-items-center rounded-lg border border-stone-200 text-stone-700 hover:bg-stone-100 md:hidden"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label="Open navigation menu"
        >
          <MenuIcon className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true">
          <button
            type="button"
            className="absolute inset-0 bg-stone-900/40"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-0 flex h-full w-72 max-w-[85vw] flex-col overflow-y-auto bg-white p-5 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-semibold uppercase tracking-wider text-stone-400">
                Navigation
              </span>
              <button
                type="button"
                className="grid h-9 w-9 place-items-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
                onClick={() => setOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <p className="mb-2 mt-2 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Guests
            </p>
            <nav className="flex flex-col gap-1" aria-label="Guest links">
              {GUEST_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={cn(linkCls(l.href), "rounded-lg px-3 py-2.5 text-base")}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
            <p className="mb-2 mt-5 text-xs font-semibold uppercase tracking-wider text-stone-400">
              Operations
            </p>
            <nav className="flex flex-col gap-1" aria-label="Operations links">
              {OPS_LINKS.map((l) => (
                <Link
                  key={l.href}
                  href={l.href}
                  className={cn(linkCls(l.href), "rounded-lg px-3 py-2.5 text-base")}
                >
                  {l.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      )}
    </header>
  );
}
