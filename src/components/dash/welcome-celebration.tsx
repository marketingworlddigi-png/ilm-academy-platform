"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./icons";

const COLORS = ["bg-primary", "bg-gold", "bg-vermilion", "bg-plum", "bg-sheet", "bg-gold-deep"] as const;

// Positions are worked out from the index, never at random, so the server and the browser draw the same pieces.
const FALL = Array.from({ length: 34 }, (_, i) => ({
  left: `${((i * 29 + 7) % 97) + 1}%`,
  delay: `${((i * 7) % 11) * 0.13}s`,
  duration: `${(3.1 + ((i * 5) % 9) * 0.32).toFixed(2)}s`,
  sway: `${(((i * 13) % 9) - 4) * 14}px`,
  spin: `${(i % 2 ? 1 : -1) * (480 + ((i * 37) % 4) * 120)}deg`,
  color: COLORS[i % COLORS.length],
  round: i % 4 === 0,
}));
const BURST = Array.from({ length: 20 }, (_, i) => {
  const angle = (i / 20) * Math.PI * 2 + (i % 2 ? 0.12 : 0);
  const far = 120 + ((i * 17) % 5) * 26;
  return { dx: `${(Math.cos(angle) * far).toFixed(1)}px`, dy: `${(Math.sin(angle) * far).toFixed(1)}px`, delay: `${(i % 5) * 0.04}s`, color: COLORS[(i + 1) % COLORS.length], spin: `${(i % 2 ? 1 : -1) * 300}deg` };
});

export type CelebrationStep = { label: string; hint: string; href: string; icon: IconName };

/**
 * The full-screen "Congratulations" shown once, right after an academy is registered (the dashboard is opened with ?welcome=1).
 * Confetti and a drawn tick are CSS animations that stop on their own; with reduced motion the confetti is not drawn at all and the
 * card simply appears. Closing it (button, Escape or the backdrop) puts the plain dashboard address in the bar, so a refresh does not repeat it.
 * Everything it says is passed in, so the page that renders it decides the wording.
 */
export function WelcomeCelebration({ academyName, heading, lead, steps, signInNote, homeHref, closeLabel, closeAria }: {
  academyName: string; heading: string; lead: string; steps: CelebrationStep[]; signInNote: string; homeHref: string; closeLabel: string; closeAria: string;
}) {
  const [open, setOpen] = useState(true);
  const primary = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);

  // The address is set to the dashboard's own, not just stripped of ?welcome: after signing in, the browser can still be showing the
  // address of the step before (the page that finishes registration), and a refresh there would not bring this page back.
  const close = () => {
    setOpen(false);
    try { window.history.replaceState(null, "", homeHref); } catch { /* the address bar keeps what it had, which is harmless */ }
  };

  useEffect(() => {
    if (!open) return;
    primary.current?.focus({ preventScroll: true }); // on a short phone screen, scrolling to the button would hide the badge and heading
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(); return; }
      if (e.key !== "Tab" || !card.current) return;
      // A small focus trap: the card has only a few controls, so Tab and Shift+Tab simply loop round them.
      const items = Array.from(card.current.querySelectorAll<HTMLElement>("a[href], button"));
      if (items.length === 0) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; document.removeEventListener("keydown", onKey); };
    // close() only reads homeHref, which does not change while this is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex overflow-x-hidden overflow-y-auto bg-primary-dark/80 p-4 pt-16 backdrop-blur-sm sm:p-6 sm:pt-20" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      {/* Confetti: decorative, so it is hidden from assistive technology and never takes a click. */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        {FALL.map((p, i) => (
          <span key={i} className={`cf-fall absolute -top-4 block ${p.round ? "h-2.5 w-2.5 rounded-full" : "h-3.5 w-2"} ${p.color}`}
            style={{ left: p.left, animationDelay: p.delay, animationDuration: p.duration, ["--sx" as string]: p.sway, ["--rot" as string]: p.spin }} />
        ))}
      </div>

      <div ref={card} role="dialog" aria-modal="true" aria-labelledby="welcome-title" aria-describedby="welcome-lead"
        className="cf-card relative m-auto w-full max-w-xl rounded-3xl border border-white/40 bg-sheet px-5 pb-5 pt-[4.5rem] shadow-[0_40px_90px_-30px_rgba(0,0,0,.65)] sm:px-9 sm:pb-8">
        {/* The badge sits half over the top edge of the card: a gold ring that pulses once, a drawn circle and a drawn tick. */}
        <div className="absolute inset-x-0 top-0 flex -translate-y-1/2 justify-center" aria-hidden="true">
          <div className="relative grid h-28 w-28 place-items-center">
            {BURST.map((b, i) => (
              <span key={i} className={`cf-burst absolute start-1/2 top-1/2 block h-2.5 w-1.5 rounded-sm ${b.color}`}
                style={{ animationDelay: `${0.35 + parseFloat(b.delay)}s`, ["--dx" as string]: b.dx, ["--dy" as string]: b.dy, ["--rot" as string]: b.spin }} />
            ))}
            <span className="cf-badge relative grid h-24 w-24 place-items-center rounded-full bg-primary text-white shadow-[0_14px_30px_-10px_rgba(8,50,63,.7)] ring-4 ring-sheet">
              <svg viewBox="0 0 48 48" className="h-16 w-16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
                <circle className="cf-ring" cx="24" cy="24" r="20" strokeWidth="2.2" pathLength="100" strokeDasharray="100" opacity=".55" />
                <path className="cf-tick" d="M14.5 25.5 21 32l13-14.5" strokeWidth="3.6" pathLength="100" strokeDasharray="100" />
              </svg>
            </span>
          </div>
        </div>

        <div className="text-center">
          <p className="text-[0.85rem] font-semibold uppercase tracking-[0.22em] text-gold-deep">Registration complete</p>
          <h2 id="welcome-title" className="mt-3 text-3xl leading-tight text-primary-dark sm:text-4xl">{heading}</h2>
          <p className="mt-2 text-lg font-semibold text-ink" dir="auto">{academyName}</p>
          <p id="welcome-lead" className="mx-auto mt-3 max-w-md text-[0.95rem] leading-relaxed text-ink-soft">{lead}</p>
        </div>

        <ul className="mt-5 divide-y divide-line rounded-2xl border border-line bg-paper-2/50">
          {steps.map((s) => (
            <li key={s.href}>
              <Link href={s.href} onClick={close} className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-sheet focus-visible:outline-2 focus-visible:outline-primary">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Icon name={s.icon} className="h-[1.1rem] w-[1.1rem]" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[0.95rem] font-semibold leading-tight">{s.label}</span>
                  <span className="mt-0.5 block text-[0.84rem] leading-snug text-ink-soft">{s.hint}</span>
                </span>
                <Icon name="arrow" className="h-4 w-4 shrink-0 text-primary transition-transform group-hover:translate-x-0.5 rtl:rotate-180" />
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-4 rounded-xl bg-paper-2/60 px-4 py-2.5 text-[0.82rem] leading-snug text-ink-soft">{signInNote}</p>

        <div className="mt-5 flex justify-center">
          <button ref={primary} type="button" onClick={close} aria-label={closeAria} className="btn btn-primary w-full sm:w-auto sm:min-w-56">{closeLabel}</button>
        </div>
      </div>
    </div>
  );
}
