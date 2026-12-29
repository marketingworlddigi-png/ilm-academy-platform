"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { fill } from "@/lib/i18n/format";

export type ShelfItem = { id: string; tabs: string[]; node: ReactNode };
export type ShelfLabels = {
  filter: string; region: string; prev: string; next: string; showing: string; range: string; single: string;
};

/** How long after the section scrolls into view the first automatic turn happens (shorter than the normal interval). */
const ENTER_MS = 1500;

/**
 * The home page's pages of course cards: filter tabs above, then the cards a page at a time (three across on wide screens, two on
 * tablets, one on phones, never a half card at the edge), with previous/next buttons, a "1 to 3 of 16" count and a gold progress line below.
 * The cards arrive already rendered by the server; this component only filters and scrolls them. A button press moves one whole page
 * and the browser's scroll snapping keeps the cards aligned, so touch swiping works the same way. Scroll positions are negative in
 * right-to-left, which `go` and `sync` account for. How many cards fit is set in CSS (--n in globals.css); the script reads it back
 * from the laid-out cards instead of keeping its own copy.
 *
 * With `autoAdvance` (milliseconds) the next page also comes by itself, and after the last page it goes back to the first. It waits a full
 * interval after any touch, key press, tab change or button press, stands still while the pointer is resting on the cards or a keyboard
 * focus is inside, while the section is off screen and while the browser tab is hidden. When the section scrolls into view the first turn
 * comes after ENTER_MS (under two seconds), so a reader who has just arrived sees it move without waiting a whole interval. Without
 * JavaScript, or for people who have asked their device for less motion, it never starts, and the arrows work as before.
 */
export function ProgramShelf({ tabs, items, labels, autoAdvance }: { tabs: { id: string; label: string }[]; items: ShelfItem[]; labels: ShelfLabels; autoAdvance?: number }) {
  const [tab, setTab] = useState(tabs[0]?.id ?? "all");
  const [view, setView] = useState({ from: 1, to: 1 });
  // Whether pages turn by themselves on this device (starts false so the server and the first browser render agree).
  const [live, setLive] = useState(false);
  const lastMove = useRef(0);
  const held = useRef({ hover: false, focus: false });
  const inView = useRef(true);
  const rail = useRef<HTMLUListElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const shown = items.filter((i) => tab === "all" || i.tabs.includes(tab)).length;

  /** Width of one card plus the gap, and how many whole cards make a page, measured from the first visible card. */
  const measure = useCallback(() => {
    const el = rail.current;
    const first = el?.querySelector<HTMLElement>("li:not([hidden])");
    if (!el || !first) return null;
    const cs = getComputedStyle(el);
    const gap = parseFloat(cs.columnGap) || 0;
    const inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const step = first.offsetWidth + gap;
    return { el, step, per: Math.max(1, Math.floor((inner + gap) / step + 0.02)), rtl: cs.direction === "rtl" };
  }, []);

  // Writes the scroll position to the DOM (no React state) and updates the count only when it changes, so scrolling never re-renders the cards.
  const sync = useCallback(() => {
    const m = measure();
    const r = root.current;
    if (!m || !r) return;
    const max = m.el.scrollWidth - m.el.clientWidth;
    const pos = Math.abs(m.el.scrollLeft);
    r.style.setProperty("--p", String(max > 0 ? Math.min(1, pos / max) : 0));
    r.style.setProperty("--w", String(max > 0 ? m.el.clientWidth / m.el.scrollWidth : 1));
    r.toggleAttribute("data-start", pos < 4);
    r.toggleAttribute("data-end", max - pos < 4);
    const count = m.el.querySelectorAll("li:not([hidden])").length;
    const from = Math.min(count, Math.round(pos / m.step) + 1);
    const to = Math.min(count, from + m.per - 1);
    setView((v) => (v.from === from && v.to === to ? v : { from, to }));
  }, [measure]);

  // A new filter always starts at its first card. This runs after the cards have been shown or hidden: resetting earlier, while the old
  // cards were still in place, let scroll snapping pull the rail back to whichever card it had been on (so "For sisters" opened on card 4).
  useEffect(() => {
    rail.current?.scrollTo({ left: 0, behavior: "instant" });
  }, [tab]);

  useEffect(() => {
    sync();
    const el = rail.current;
    if (!el) return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sync, tab]);

  /** Moves to the previous or next page. Pages start at card 0, per, 2 x per ...; the last one is clamped by the browser so it never shows a lone card. */
  const go = useCallback((dir: 1 | -1) => {
    const m = measure();
    if (!m) return;
    const idx = Math.round(Math.abs(m.el.scrollLeft) / m.step);
    const target = dir === 1 ? (Math.floor(idx / m.per) + 1) * m.per : Math.max(0, (Math.ceil(idx / m.per) - 1) * m.per);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    m.el.scrollTo({ left: (m.rtl ? -1 : 1) * target * m.step, behavior: calm ? "auto" : "smooth" });
  }, [measure]);

  useEffect(() => {
    if (!autoAdvance) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setLive(!calm.matches);
    update();
    calm.addEventListener("change", update);
    return () => calm.removeEventListener("change", update);
  }, [autoAdvance]);

  useEffect(() => {
    const r = root.current;
    if (!autoAdvance || !live || !r) return;
    lastMove.current = Date.now();
    const seen = new IntersectionObserver(([e]) => {
      inView.current = e.isIntersecting;
      if (e.isIntersecting) {
        // Back in view: the first turn is due in ENTER_MS, not a whole interval. A pointer that was already resting where the cards
        // landed (the page moved under it, the pointer did not) must not hold the turn back, so only a real pointer move counts again.
        lastMove.current = Date.now() - Math.max(0, autoAdvance - ENTER_MS);
        held.current.hover = false;
      }
    }, { threshold: 0.4 });
    seen.observe(r);
    // A tenth-of-a-second check against the time of the last move, so a touch or a button press simply moves that time forward and the
    // first turn after scrolling in lands close to ENTER_MS. (A one-second check let a 6 second wait feel like 7.)
    const id = window.setInterval(() => {
      if (held.current.hover || held.current.focus || !inView.current || document.hidden) return;
      if (Date.now() - lastMove.current < autoAdvance) return;
      lastMove.current = Date.now();
      const m = measure();
      if (!m) return;
      const max = m.el.scrollWidth - m.el.clientWidth;
      if (max < 4) return;
      if (Math.abs(m.el.scrollLeft) >= max - 4) m.el.scrollTo({ left: 0, behavior: "smooth" });
      else go(1);
    }, 100);
    return () => { window.clearInterval(id); seen.disconnect(); };
  }, [autoAdvance, live, measure, go]);

  /** The reader did something, so the next automatic turn waits a full interval from now. */
  const touched = () => { lastMove.current = Date.now(); };

  const from = Math.min(view.from, Math.max(1, shown));
  const to = Math.min(view.to, shown);
  const count = from >= to ? fill(labels.single, { n: from, total: shown }) : fill(labels.range, { from, to, total: shown });

  return (
    <div
      ref={root} className="pshelf" data-start=""
      onPointerDownCapture={touched} onKeyDownCapture={touched} onWheel={(e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) touched(); }}
      onPointerMove={(e) => { if (e.pointerType === "mouse") held.current.hover = true; }}
      onPointerLeave={() => { held.current.hover = false; touched(); }}
      onFocus={(e) => { held.current.focus = e.target.matches(":focus-visible"); }}
      onBlur={() => { held.current.focus = false; touched(); }}>
      <div role="group" aria-label={labels.filter} className="flex flex-wrap gap-2">
        {tabs.map((x) => (
          <button key={x.id} type="button" aria-pressed={tab === x.id} onClick={() => setTab(x.id)}
            className="pshelf-tab rounded-full border px-4 py-2 text-sm font-semibold transition-colors">
            {x.label}
          </button>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">{fill(labels.showing, { n: shown })}</p>

      <ul ref={rail} tabIndex={0} role="region" aria-label={labels.region} onScroll={sync} className="pshelf-rail">
        {items.map((i) => (
          <li key={i.id} hidden={!(tab === "all" || i.tabs.includes(tab))} className="pshelf-item">
            {i.node}
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-4 sm:gap-6">
        <p className="pshelf-count tabular-nums">{count}</p>
        <span aria-hidden="true" className="pshelf-track relative block h-0.5 flex-1 bg-white/20">
          <span className="pshelf-thumb absolute inset-y-0 bg-gold" />
        </span>
        <div className="flex gap-2">
          <button type="button" aria-label={labels.prev} onClick={() => go(-1)} className="pshelf-btn pshelf-prev">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100"><path d="M13 8H3M7.5 3.5L3 8l4.5 4.5" /></svg>
          </button>
          <button type="button" aria-label={labels.next} onClick={() => go(1)} className="pshelf-btn pshelf-next">
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="rtl:-scale-x-100"><path d="M3 8h10M8.5 3.5L13 8l-4.5 4.5" /></svg>
          </button>
        </div>
      </div>
    </div>
  );
}
