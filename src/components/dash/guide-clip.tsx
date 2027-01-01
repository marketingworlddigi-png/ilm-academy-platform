"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import type { Block, Clip } from "@/modules/academy-platform/guide-content";

/**
 * One "How to use" clip: a small drawn copy of a dashboard page with a cursor that goes to each step's target, types into fields and
 * brings up what the page shows next, looping. The window is decorative (aria-hidden): the same steps are written out in the list
 * beside it, which is what a screen reader reads, and any step can be pressed to jump to it.
 *
 * The clip plays only while it is on screen, stops for people who ask their device for less motion (they step through it by hand), and
 * has a Pause button. Everything in it is drawn from guide-content.ts; nothing here reads or writes the academy's data.
 */

const STEP_MS = 3600;
const HOLD_MS = 2200;
const TYPE_DELAY_MS = 800;

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", notify);
      return () => m.removeEventListener("change", notify);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

type Shown = { text: string; typing: boolean; plain: boolean };

export function GuideClip({ clip, label }: { clip: Clip; label: string }) {
  const steps = clip.steps;
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState({ step: -1, n: 0 });
  const [wanted, setWanted] = useState(true);
  const [onScreen, setOnScreen] = useState(false);
  const still = useReducedMotion();
  const running = wanted && onScreen && !still;

  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const placed = useRef(false);

  const step = steps[i];
  const text = step.type ?? "";
  const perChar = text ? Math.max(18, Math.min(38, Math.floor(1700 / text.length))) : 38;

  const go = useCallback((n: number) => {
    setI(n);
    setTyped({ step: -1, n: 0 });
  }, []);

  // Play only while the clip is on screen.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Move on to the next step, and back to the first after a short rest on the last.
  useEffect(() => {
    if (!running) return;
    const last = i === steps.length - 1;
    const t = setTimeout(() => go(last ? 0 : i + 1), STEP_MS + (last ? HOLD_MS : 0));
    return () => clearTimeout(t);
  }, [running, i, steps.length, go]);

  // Type the step's text into its field once the cursor has arrived.
  useEffect(() => {
    if (!running || !text) return;
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      let n = 0;
      iv = setInterval(() => {
        n += 1;
        setTyped({ step: i, n });
        if (n >= text.length && iv) clearInterval(iv);
      }, perChar);
    }, TYPE_DELAY_MS);
    return () => { clearTimeout(start); if (iv) clearInterval(iv); };
  }, [running, i, text, perChar]);

  // Put the cursor on the step's target. It glides there (CSS transition); a resize puts it straight back without gliding.
  useEffect(() => {
    const b = body.current;
    const c = cursor.current;
    if (!b || !c) return;
    const place = (glide: boolean) => {
      const el = b.querySelector<HTMLElement>(`[data-b="${step.at}"]`);
      if (!el) return;
      const bb = b.getBoundingClientRect();
      const eb = el.getBoundingClientRect();
      const field = el.dataset.k === "field";
      const x = eb.left - bb.left + Math.min(eb.width * 0.5, eb.width - 16);
      const y = eb.top - bb.top + eb.height * (field ? 0.74 : 0.56);
      if (!glide || !placed.current) {
        c.style.transition = "none";
        c.style.transform = `translate(${x}px, ${y}px)`;
        void c.offsetWidth;
        c.style.transition = "";
        placed.current = true;
      } else {
        c.style.transform = `translate(${x}px, ${y}px)`;
      }
      c.style.opacity = "1";
    };
    place(true);
    let first = true;
    const ro = new ResizeObserver(() => {
      if (first) { first = false; return; }
      place(false);
    });
    ro.observe(b);
    return () => ro.disconnect();
  }, [step.at]);

  // What the page looks like at this step.
  const revealed = new Set<string>();
  for (let j = 0; j <= i; j++) for (const id of steps[j].show ?? []) revealed.add(id);
  const hiddenIds = new Set(clip.hidden ?? []);

  const shownValue = (b: Extract<Block, { k: "field" }>): Shown => {
    let last = -1;
    for (let j = 0; j <= i; j++) if (steps[j].at === b.id && steps[j].type != null) last = j;
    if (last < 0) return { text: b.value ?? "", typing: false, plain: !!b.value && !!b.select };
    const full = steps[last].type ?? "";
    if (last < i || !running) return { text: full, typing: false, plain: false };
    const n = typed.step === i ? typed.n : 0;
    if (b.select) return { text: n > 0 ? full : (b.value ?? ""), typing: false, plain: n === 0 };
    return { text: full.slice(0, n), typing: n < full.length, plain: false };
  };

  const view = (b: Block) => {
    const hide = hiddenIds.has(b.id) && !revealed.has(b.id);
    const active = step.at === b.id;
    const fade = hide ? "opacity-0" : "opacity-100 delay-[800ms]";
    const half = "w" in b && b.w === "half" ? "w-[calc(50%-0.3125rem)]" : "w-full";
    const ring = active ? "ring-2 ring-gold" : "";

    if (b.k === "stat") {
      return (
        <div key={b.id} data-b={b.id} data-k="stat" className={`${half} rounded-lg border border-line bg-paper-2 px-3 py-2 transition-opacity duration-500 ${fade} ${ring}`}>
          <p className="truncate text-[0.84rem] font-semibold text-ink-soft">{b.label}</p>
          <p className="font-display text-[1.45rem] leading-tight text-primary-dark">{b.value}</p>
        </div>
      );
    }
    if (b.k === "btn") {
      const tone = b.tone === "primary" ? "bg-primary text-white" : "border border-line bg-white text-ink";
      return (
        <div key={b.id} data-b={b.id} data-k="btn" className={`inline-flex max-w-full items-center rounded-lg px-3 py-1.5 text-[0.84rem] font-semibold transition-opacity duration-500 ${tone} ${fade} ${ring}`}>
          <span className="truncate">{b.label}</span>
        </div>
      );
    }
    if (b.k === "field") {
      const v = shownValue(b);
      return (
        <div key={b.id} data-b={b.id} data-k="field" className={`${half} transition-opacity duration-500 ${fade}`}>
          <p className="truncate text-[0.84rem] font-semibold text-ink-soft">{b.label}</p>
          <div className={`mt-1 flex h-8 items-center justify-between gap-2 rounded-md border border-line bg-white px-2.5 text-[0.84rem] ${ring}`}>
            <span className={`min-w-0 truncate ${v.plain ? "text-ink-soft" : "text-ink"}`}>
              {v.text}
              {v.typing && <span className="ml-px inline-block h-3.5 w-px animate-pulse bg-ink align-middle" />}
            </span>
            {b.select && (
              <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0 text-ink-soft" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 4.5 6 8l3.5-3.5" /></svg>
            )}
          </div>
        </div>
      );
    }
    if (b.k === "row") {
      return (
        <div key={b.id} data-b={b.id} data-k="row" className={`flex w-full items-center gap-2 rounded-lg border border-line bg-white px-3 py-2 text-[0.84rem] transition-opacity duration-500 ${fade} ${ring}`}>
          {b.cells.map((c, n) => (
            <span key={n} className={`min-w-0 truncate ${n === 0 ? "font-semibold text-ink" : "text-ink-soft"}`}>{c}</span>
          ))}
          {b.pill && <span className="ml-auto shrink-0 rounded-full bg-[#fdefd0] px-2 py-0.5 text-[0.84rem] font-semibold text-gold-deep">{b.pill}</span>}
        </div>
      );
    }
    if (b.k === "tabs") {
      return (
        <div key={b.id} data-b={b.id} data-k="tabs" className={`flex w-full flex-wrap gap-1.5 transition-opacity duration-500 ${fade}`}>
          {b.items.map((t, n) => (
            <span key={t} className={`rounded-full border px-2.5 py-1 text-[0.84rem] font-semibold ${n === 0 ? "border-primary bg-primary text-white" : "border-line bg-white text-ink-soft"} ${active && n === 0 ? "ring-2 ring-gold" : ""}`}>{t}</span>
          ))}
        </div>
      );
    }
    return (
      <div key={b.id} data-b={b.id} data-k="note" className={`w-full rounded-lg border-l-4 border-gold bg-paper-2 px-3 py-2 text-[0.84rem] leading-snug text-ink transition-opacity duration-500 ${fade} ${ring}`}>{b.text}</div>
    );
  };

  return (
    <div ref={root} role="group" aria-label={`${label}, step by step`} className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start">
      <div>
        <div aria-hidden="true" dir="ltr" className="pointer-events-none select-none overflow-hidden rounded-xl border border-line bg-sheet shadow-[0_10px_30px_-12px_rgba(8,50,63,0.35)]">
          <div className="flex items-center gap-1.5 border-b border-line bg-paper-2 px-3 py-2">
            <span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" /><span className="h-2 w-2 rounded-full bg-line" />
            <span className="ml-2 truncate text-[0.84rem] font-semibold text-ink-soft">{clip.bar}</span>
          </div>
          <div ref={body} className="relative flex min-h-[13rem] flex-wrap content-start gap-2.5 p-3.5">
            {clip.blocks.map(view)}
            <div ref={cursor} className="absolute left-0 top-0 z-10 opacity-0 transition-transform duration-700 ease-in-out" style={{ transform: "translate(80%, 12px)" }}>
              <span key={i} className="gc-ping absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-gold" />
              <svg viewBox="0 0 20 24" className="h-[22px] w-[18px] drop-shadow-[0_2px_2px_rgba(0,0,0,0.3)]"><path d="M2 1.5v17l4.6-4.2 3.4 7.2 3-1.4-3.3-7H17z" fill="#0c3a44" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
            </div>
          </div>
          <div className="h-1 bg-paper-2">
            {running && <div key={`${i}:${running}`} className="gc-progress h-full bg-gold" style={{ "--gc-ms": `${STEP_MS + (i === steps.length - 1 ? HOLD_MS : 0)}ms` } as CSSProperties} />}
          </div>
        </div>
        <p aria-hidden="true" className="mt-3 min-h-[2.7rem] text-[0.88rem] leading-snug text-ink lg:hidden">{step.say}</p>
        <div className="mt-2 flex items-center gap-3">
          <button type="button" onClick={() => setWanted((w) => !w)} className="btn btn-ghost inline-flex items-center gap-2 !px-3 !py-1.5 text-[0.82rem]" aria-label={wanted && !still ? `Pause the ${label} clip` : `Play the ${label} clip`}>
            {wanted && !still ? (
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.4" height="11" rx="1" /><rect x="9.6" y="2.5" width="3.4" height="11" rx="1" /></svg>
            ) : (
              <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" /></svg>
            )}
            {wanted && !still ? "Pause" : "Play"}
          </button>
          <span className="text-[0.84rem] text-ink-soft">Step {i + 1} of {steps.length}</span>
        </div>
      </div>

      <ol className="space-y-1.5">
        {steps.map((s, n) => (
          <li key={n}>
            <button type="button" onClick={() => { go(n); setWanted(false); }} aria-current={n === i ? "step" : undefined}
              className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-start transition-colors ${n === i ? "border-gold bg-paper-2" : "border-transparent hover:bg-paper-2/70"}`}>
              <span className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[0.84rem] font-bold ${n === i ? "bg-primary text-white" : "bg-paper-2 text-ink-soft"}`}>{n + 1}</span>
              <span className="min-w-0 text-[0.9rem] leading-snug text-ink">{s.say}</span>
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
