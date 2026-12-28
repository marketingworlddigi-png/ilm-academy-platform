"use client";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { HeaderAuth, type AuthLabels } from "./header-auth";
import { LocaleSwitch } from "./locale-switch";
import { LibrarySearch } from "./library-search";

type NavLink = { href: string; label: string };
/** An item with `groups` gets a toggle that expands it in place: each group is a heading link with its own list of links. */
type Item = NavLink & { toggleLabel?: string; groups?: Array<NavLink & { items: NavLink[] }> };
type Lang = { code: string; label: string };
type Labels = AuthLabels & { menu: string; language: string };

// Menu for screens below 1024px: a button that opens a full-width panel. Esc closes, Tab stays inside the panel, focus returns to the button.
// tone="bar" is the small outlined button for the dark compact bar; its panel scrolls on its own because the bar is pinned to the screen.
// There can be two menus on a page (main row and compact bar), so each panel gets its own id.
export function MobileMenu({ locale, nav, langs, labels, search, accountHref, loginHref, signupHref, tone = "light" }: {
  locale: string; nav: Item[]; langs: Lang[]; labels: Labels; search: { action: string; label: string; submit: string }; accountHref: string; loginHref: string; signupHref: string; tone?: "light" | "bar";
}) {
  const bar = tone === "bar";
  const panelId = `mobile-menu-${useId()}`;
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const focusables = () => Array.from(panel.current?.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([disabled])") ?? []);
    // First nav link, not the search field: focusing an input would raise the on-screen keyboard the moment the menu opens
    (panel.current?.querySelector<HTMLElement>("nav a[href]") ?? focusables()[0])?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); button.current?.focus(); return; }
      if (e.key !== "Tab") return;
      const items = [button.current, ...focusables()].filter(Boolean) as HTMLElement[];
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button ref={button} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}
        className={bar
          ? "flex h-9 min-w-9 items-center justify-center gap-2 rounded-full border border-white/30 px-2.5 text-xs font-semibold text-white transition-colors hover:border-gold hover:text-gold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold sm:px-3.5"
          : "flex h-11 items-center gap-2 rounded-[10px] border border-line px-3 text-sm font-semibold text-primary-dark"}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
        </svg>
        <span className={bar ? "max-sm:sr-only" : undefined}>{labels.menu}</span>
      </button>
      {open && (
        <div ref={panel} id={panelId} role="dialog" aria-label={labels.menu} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) { setOpen(false); setExpanded(null); } }}
          className={`absolute inset-x-0 top-full z-40 border-b border-line bg-sheet px-5 pb-6 pt-2 text-start text-base shadow-lg ${bar ? "smart-scroll max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain text-ink" : ""}`}>
          <LibrarySearch action={search.action} label={search.label} submit={search.submit} className="mb-1 mt-3" />
          <nav aria-label={labels.menu} className="flex flex-col">
            {nav.map((n, ni) => {
              if (!n.groups?.length) return <Link key={n.href} href={n.href} className="border-b border-line py-3.5 text-lg font-semibold text-ink">{n.label}</Link>;
              const isOpen = expanded === n.href;
              return (
                <div key={n.href} className="border-b border-line">
                  <div className="flex items-stretch justify-between gap-2">
                    <Link href={n.href} className="flex-1 py-3.5 text-lg font-semibold text-ink">{n.label}</Link>
                    <button type="button" aria-expanded={isOpen} aria-controls={`mobile-sub-${ni}`} aria-label={n.toggleLabel ?? n.label}
                      onClick={() => setExpanded(isOpen ? null : n.href)} className="flex w-12 items-center justify-center text-primary-dark">
                      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.6" className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}><path d="M2 3.5l3 3 3-3" /></svg>
                    </button>
                  </div>
                  {isOpen && (
                    <div id={`mobile-sub-${ni}`} className="mb-3 rounded-[10px] bg-surface px-4 pb-2 pt-1">
                      {n.groups.map((g, gi) => (
                        <div key={g.href} className={gi > 0 ? "border-t border-line" : ""}>
                          <Link href={g.href} className="flex min-h-11 items-center font-semibold text-primary-dark">{g.label}</Link>
                          {g.items.length > 0 && (
                            <ol className="grid grid-cols-2 gap-x-3 pb-2">
                              {g.items.map((l, i) => (
                                <li key={l.href}>
                                  <Link href={l.href} className="flex min-h-11 items-center gap-2.5 text-[0.95rem] leading-snug text-ink-soft">
                                    <span aria-hidden="true" className="w-4 shrink-0 text-center font-display text-lg leading-none text-vermilion">{i + 1}</span>
                                    <span>{l.label}</span>
                                  </Link>
                                </li>
                              ))}
                            </ol>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          <LocaleSwitch langs={langs} current={locale} variant="pills" label={labels.language} onPick={() => setOpen(false)} />
          <div className="mt-5 flex flex-col gap-2 [&_.btn]:w-full [&_form]:w-full" onClick={() => setOpen(false)}>
            <HeaderAuth locale={locale} labels={labels} accountHref={accountHref} loginHref={loginHref} signupHref={signupHref} />
          </div>
        </div>
      )}
    </div>
  );
}
