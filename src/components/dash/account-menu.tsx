"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { useSidebar } from "./sidebar-state";

export type AccountLink = { href: string; label: string; icon: IconName; gold?: boolean };

const ITEM = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[0.84rem] font-medium transition-colors hover:bg-white/[0.08]";

/**
 * The foot of the dashboard side menu. One quiet row shows who is signed in; pressing it opens a small panel with the account links
 * (switch dashboard, view the public page, sign-in security) and Sign out, so they no longer take five rows of the menu.
 * The panel closes on Escape, on a click outside it, and when a link is followed. `children` is the Sign out form, built on the server.
 */
export function AccountMenu({ who, links, label = "Account", children }: { who?: string | null; links: AccountLink[]; label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { collapsed } = useSidebar();
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  // A student's line reads "Roll no. 12 · name@example.com": the letter on the badge comes from the address.
  const initial = who?.split("·").pop()?.trim().charAt(0).toUpperCase();

  return (
    <div ref={box} className="relative">
      {open && (
        <div id="dash-account-menu" className={`absolute z-30 rounded-xl bg-primary-dark p-1.5 shadow-2xl shadow-black/50 ring-1 ring-white/15 [background-image:linear-gradient(rgba(255,255,255,.09),rgba(255,255,255,.09))] ${collapsed ? "bottom-0 ms-4 w-60 start-full" : "bottom-full end-0 start-0 mb-2"}`}>
          {who && <p className="mb-1 break-all border-b border-white/10 px-3 pb-2 pt-1.5 text-[0.74rem] leading-snug text-white/60">{who}</p>}
          {links.map((l) => (
            <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className={`${ITEM} ${l.gold ? "text-gold" : "text-white/75 hover:text-white"}`}>
              <Icon name={l.icon} className={`h-[1.05rem] w-[1.05rem] ${l.gold ? "" : "text-white/55"}`} /> {l.label}
            </Link>
          ))}
          <div className="mt-1 border-t border-white/10 pt-1">{children}</div>
        </div>
      )}
      <button ref={trigger} type="button" aria-expanded={open} aria-controls="dash-account-menu" onClick={() => setOpen((o) => !o)}
        title={collapsed ? label : undefined} aria-label={collapsed ? label : undefined}
        className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-start transition-colors hover:bg-white/[0.07] ${collapsed ? "justify-center px-0" : ""}`}>
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-gold text-[0.8rem] font-bold text-ink">
          {initial || <Icon name="users" className="h-4 w-4" />}
        </span>
        <span className={`min-w-0 flex-1 ${collapsed ? "hidden" : ""}`}>
          <span className="block truncate text-[0.84rem] font-medium text-white">{label}</span>
          {who && <span className="block truncate text-[0.72rem] text-white/55">{who}</span>}
        </span>
        <svg aria-hidden="true" viewBox="0 0 24 24" className={`h-[1.05rem] w-[1.05rem] shrink-0 text-white/55 ${collapsed ? "hidden" : ""}`} fill="currentColor">
          <circle cx="12" cy="5" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="12" cy="19" r="1.7" />
        </svg>
      </button>
    </div>
  );
}
