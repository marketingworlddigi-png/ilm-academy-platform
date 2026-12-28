"use client";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from "pdfjs-dist";
import { PdfCanvas } from "./pdf-canvas";
import {
  MAX_ZOOM, MIN_ZOOM, clampPage, keyEffect, pageAtOffset, parsePageInput, parseTheme, parseView, stepZoom,
  type ReaderTheme, type ReaderView,
} from "@/modules/library/reader-math";

export type PdfLabels = {
  loading: string; expired: string; failed: string; pages: string; page: string;
  pageOf: string; goToPage: string; prev: string; next: string; zoomIn: string; zoomOut: string; fit: string;
  thumbnails: string; display: string; layout: string; scroll: string; single: string;
  theme: string; light: string; sepia: string; night: string; fullscreen: string; exitFullscreen: string; download: string;
};

type Props = {
  url: string;
  title: string;
  backHref: string;
  backLabel: string;
  /** Set only when this reader may offer a download; the download page does the access check. */
  downloadHref?: string;
  rtl: boolean;
  labels: PdfLabels;
};

type Load =
  | { kind: "loading"; pct: number | null }
  | { kind: "error"; message: string }
  | { kind: "ready"; doc: PDFDocumentProxy; ratio: number };

const PREF = "ilm-reader:";
const readPref = (k: string): string | null => { try { return localStorage.getItem(PREF + k); } catch { return null; } };
const writePref = (k: string, v: string) => { try { localStorage.setItem(PREF + k, v); } catch { /* private mode: the choice just is not remembered */ } };

/** Stroke icons on a 24 grid. `flip` mirrors a directional icon in right-to-left languages. */
const PATHS = {
  prev: "M15 5l-7 7 7 7", back: "M15 5l-7 7 7 7", plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  download: "M12 4v11M7 10.5l5 5 5-5M5 19.5h14", thumbs: "M3.5 5h17v14h-17zM9.5 5v14", display: "M4 7h9M17 7h3M4 17h3M11 17h9M15 4v6M7 14v6",
  enter: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", exit: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  scroll: "M7 3.5h10v7H7zM7 13.5h10v7H7z", single: "M7 3.5h10v17H7z", check: "M5 12.5l4.5 4.5L19 7",
} as const;
function Icon({ name, flip = false }: { name: keyof typeof PATHS; flip?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={flip ? "rtl:-scale-x-100" : undefined}>
      <path d={PATHS[name]} />
    </svg>
  );
}
/** Offset of page i (0-based) from the top of the scroll area; the page list is `wrap`, a positioned child of that area. */
const topOf = (wrap: HTMLElement, i: number) => wrap.offsetTop + (wrap.children[i] as HTMLElement).offsetTop;

const NextIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:-scale-x-100"><path d="M9 5l7 7-7 7" /></svg>
);

export function PdfReader({ url, title, backHref, backLabel, downloadHref, rtl, labels }: Props) {
  const [load, setLoad] = useState<Load>({ kind: "loading", pct: null });
  const root = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const menuBox = useRef<HTMLDivElement>(null);
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [thumbRoot, setThumbRoot] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<ReaderView>(() => parseView(readPref("view")));
  const [theme, setTheme] = useState<ReaderTheme>(() => parseTheme(readPref("theme")));
  const [zoom, setZoom] = useState(1);
  const [page, setPage] = useState(1);
  const [thumbs, setThumbs] = useState(false);
  const [menu, setMenu] = useState(false);
  const [full, setFull] = useState(false);
  const [canFull] = useState(() => typeof document !== "undefined" && !!document.fullscreenEnabled);
  const [draft, setDraft] = useState<string | null>(null);

  const doc = load.kind === "ready" ? load.doc : null;
  const total = doc?.numPages ?? 0;

  // Latest values for callbacks that must stay stable (the resize observer, key handler).
  const live = useRef({ page, view });
  useEffect(() => { live.current = { page, view }; });

  // ---- Load the file: fetched once up front, because the signed link lives only 60 seconds. ----
  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | null = null;
    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status === 400 || res.status === 403 ? "expired" : "fetch");
        const expected = Number(res.headers.get("content-length")) || 0;
        const chunks: Uint8Array[] = [];
        let got = 0;
        let lastPct = -1;
        if (res.body) {
          const reader = res.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (cancelled) return void reader.cancel();
            chunks.push(value); got += value.length;
            const pct = expected > 0 ? Math.min(99, Math.floor((got / expected) * 100)) : -1;
            if (pct !== lastPct) { lastPct = pct; setLoad({ kind: "loading", pct: pct >= 0 ? pct : null }); }
          }
        } else {
          const buf = new Uint8Array(await res.arrayBuffer());
          chunks.push(buf); got = buf.length;
        }
        const data = new Uint8Array(got);
        let at = 0;
        for (const ch of chunks) { data.set(ch, at); at += ch.length; }
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        task = pdfjs.getDocument({ data });
        const loaded = await task.promise;
        if (cancelled) return void task.destroy();
        const first = (await loaded.getPage(1)).getViewport({ scale: 1 });
        if (!cancelled) setLoad({ kind: "ready", doc: loaded, ratio: first.height / first.width });
      } catch (e) {
        if (!cancelled) setLoad({ kind: "error", message: e instanceof Error && e.message === "expired" ? labels.expired : labels.failed });
      }
    })();
    return () => { cancelled = true; void task?.destroy(); };
    // labels only change with the locale, which remounts the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  // ---- The reader takes over the screen: page behind it stops scrolling and leaves the tab order. ----
  useEffect(() => {
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    const outside = Array.from(document.querySelectorAll<HTMLElement>("body > header, body > footer"));
    outside.forEach((n) => n.setAttribute("inert", ""));
    return () => { html.style.overflow = before; outside.forEach((n) => n.removeAttribute("inert")); };
  }, []);

  useEffect(() => { writePref("view", view); }, [view]);
  useEffect(() => { writePref("theme", theme); }, [theme]);

  // Keys work as soon as the book is on screen.
  useEffect(() => { if (doc) scroller?.focus({ preventScroll: true }); }, [doc, scroller]);

  // ---- Full screen ----
  useEffect(() => {
    const on = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const toggleFull = useCallback(() => {
    const el = root.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void el.requestFullscreen().catch(() => undefined);
  }, []);

  // ---- Keeping the reader's place when the page sizes change (zoom, resize, layout switch) ----
  const anchor = useRef<{ page: number; frac: number; top?: boolean } | null>(null);
  const captureAnchor = useCallback(() => {
    const wrap = pages.current;
    const { page: p, view: v } = live.current;
    if (!scroller || !wrap || v !== "scroll") return;
    // Right at the top the sheet's padding would make the saved fraction slightly negative and nudge the page on every zoom.
    if (scroller.scrollTop <= 1) { anchor.current = { page: 1, frac: 0, top: true }; return; }
    const el = wrap.children[p - 1] as HTMLElement | undefined;
    if (el) anchor.current = { page: p, frac: (scroller.scrollTop - topOf(wrap, p - 1)) / Math.max(el.offsetHeight, 1) };
  }, [scroller]);

  useEffect(() => {
    if (!scroller) return;
    const ro = new ResizeObserver(([e]) => {
      captureAnchor();
      setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) });
    });
    ro.observe(scroller);
    return () => ro.disconnect();
  }, [scroller, captureAnchor]);

  useLayoutEffect(() => {
    if (!scroller) return;
    const wrap = pages.current;
    const a = anchor.current;
    anchor.current = null;
    if (a?.top && view === "scroll") scroller.scrollTop = 0;
    else if (a && wrap && view === "scroll") {
      const el = wrap.children[a.page - 1] as HTMLElement | undefined;
      if (el) scroller.scrollTop = topOf(wrap, a.page - 1) + a.frac * el.offsetHeight;
    } else if (view === "single") scroller.scrollTop = 0;
    // A page wider than the screen opens centred, not stuck to one edge.
    scroller.scrollLeft = ((scroller.scrollWidth - scroller.clientWidth) / 2) * (rtl ? -1 : 1);
  }, [zoom, size.w, size.h, view, scroller, rtl]);

  // ---- Which page is current while scrolling ----
  useEffect(() => {
    if (!scroller || !doc || view !== "scroll") return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const wrap = pages.current;
      if (!wrap || wrap.children.length === 0) return;
      const n = wrap.children.length;
      if (scroller.scrollTop <= 1) setPage(1);
      else if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2) setPage(n);
      else setPage(pageAtOffset(n, (i) => topOf(wrap, i), scroller.scrollTop + scroller.clientHeight * 0.4));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => { scroller.removeEventListener("scroll", onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [scroller, doc, view]);

  const goTo = useCallback((n: number) => {
    const p = clampPage(n, total);
    setPage(p);
    const wrap = pages.current;
    if (!scroller) return;
    if (live.current.view === "single" || !wrap) { scroller.scrollTop = 0; return; }
    scroller.scrollTop = topOf(wrap, p - 1) - 8;
  }, [scroller, total]);

  const changeZoom = useCallback((z: number) => {
    captureAnchor();
    setZoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z)));
  }, [captureAnchor]);

  const changeView = (v: ReaderView) => {
    if (v === view) return;
    anchor.current = { page, frac: 0 };
    setZoom(1);
    setView(v);
  };

  // The current thumbnail stays in view in the side panel.
  useEffect(() => {
    if (!thumbs || !thumbRoot) return;
    const el = thumbRoot.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pr = thumbRoot.getBoundingClientRect();
    if (r.top < pr.top || r.bottom > pr.bottom) thumbRoot.scrollTop += r.top - pr.top - pr.height / 2 + r.height / 2;
  }, [page, thumbs, thumbRoot]);

  // The display menu closes on an outside click.
  useEffect(() => {
    if (!menu) return;
    const away = (e: PointerEvent) => { if (!menuBox.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Tab") root.current?.setAttribute("data-ring", "");
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA") return;
    if (e.key === "Escape" && menu) { setMenu(false); return; }
    const effect = keyEffect(e, { rtl, view });
    if (!effect || !doc) return;
    e.preventDefault();
    if (effect === "prev") goTo(page - 1);
    else if (effect === "next") goTo(page + 1);
    else if (effect === "first") goTo(1);
    else if (effect === "last") goTo(total);
    else if (effect === "zoom-in") changeZoom(stepZoom(zoom, 1));
    else if (effect === "zoom-out") changeZoom(stepZoom(zoom, -1));
    else if (effect === "zoom-reset") changeZoom(1);
    else if (effect === "fullscreen" && canFull) toggleFull();
  };

  const commitDraft = () => {
    const n = draft === null ? null : parsePageInput(draft, total);
    setDraft(null);
    if (n !== null) goTo(n);
  };

  const padX = size.w < 640 ? 12 : 24;
  const avail = { w: Math.max(size.w - padX * 2, 120), h: Math.max(size.h - 32, 120) };
  const ready = doc !== null && size.w > 0;
  const progress = total > 1 ? ((page - 1) / (total - 1)) * 100 : 100;

  return (
    <div ref={root} onKeyDown={onKeyDown} onPointerDown={() => root.current?.removeAttribute("data-ring")} data-theme={theme} className="rd fixed inset-0 z-[60] flex flex-col">
      {/* Top bar */}
      <div className="rd-bar relative z-30 flex h-14 items-center gap-1 border-b px-1.5 sm:px-3">
        <Link href={backHref} className="rd-btn gap-1 px-2 text-sm font-semibold" aria-label={backLabel} title={backLabel}>
          <Icon name="back" flip /><span className="hidden max-w-[14rem] truncate sm:inline">{backLabel}</span>
        </Link>
        <div className="min-w-0 flex-1 px-1 sm:px-3">
          <h1 className="truncate text-sm font-semibold leading-tight sm:text-base" title={title}>{title}</h1>
          {doc && <p className="hidden text-xs leading-tight sm:block" style={{ color: "var(--rd-sub)" }}>{labels.pages.replace("{n}", String(total))}</p>}
        </div>
        <button type="button" className="rd-btn" aria-pressed={thumbs} disabled={!doc} onClick={() => setThumbs((v) => !v)} aria-label={labels.thumbnails} title={labels.thumbnails}><Icon name="thumbs" flip /></button>
        <div ref={menuBox} className="relative">
          <button type="button" className="rd-btn" aria-expanded={menu} aria-haspopup="true" disabled={!doc} onClick={() => setMenu((v) => !v)} aria-label={labels.display} title={labels.display}><Icon name="display" /></button>
          {menu && (
            <div className="rd-menu absolute end-0 top-full z-40 mt-1.5 w-64 rounded-xl border p-3 shadow-2xl">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--rd-sub)" }}>{labels.layout}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {([["scroll", labels.scroll], ["single", labels.single]] as const).map(([v, text]) => (
                  <button key={v} type="button" aria-pressed={view === v} onClick={() => changeView(v)} className="rd-choice flex-col gap-1 py-2 text-xs"><Icon name={v} />{text}</button>
                ))}
              </div>
              <p className="mb-1.5 mt-3 text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--rd-sub)" }}>{labels.theme}</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([["light", labels.light, "#ffffff"], ["sepia", labels.sepia, "#f1e3c2"], ["night", labels.night, "#1a1f22"]] as const).map(([v, text, swatch]) => (
                  <button key={v} type="button" aria-pressed={theme === v} onClick={() => setTheme(v)} className="rd-choice flex-col gap-1 py-2 text-xs">
                    <span aria-hidden="true" className="block h-5 w-5 rounded-full border" style={{ background: swatch, borderColor: "var(--rd-line)" }} />{text}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        {downloadHref && <a href={downloadHref} className="rd-btn" aria-label={labels.download} title={labels.download}><Icon name="download" /></a>}
        {canFull && (
          <button type="button" className="rd-btn" onClick={toggleFull} aria-pressed={full} aria-label={full ? labels.exitFullscreen : labels.fullscreen} title={full ? labels.exitFullscreen : labels.fullscreen}>
            <Icon name={full ? "exit" : "enter"} />
          </button>
        )}
        {doc && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5" style={{ background: "var(--rd-line)" }}><span className="block h-full" style={{ width: `${progress}%`, background: "var(--rd-accent)" }} /></span>}
      </div>

      {/* Body */}
      <div className="relative flex min-h-0 flex-1">
        {thumbs && doc && (
          <>
            <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0 z-10 bg-black/40 md:hidden" onClick={() => setThumbs(false)} />
            <aside ref={setThumbRoot} aria-label={labels.thumbnails} className="rd-bar absolute inset-y-0 start-0 z-20 w-40 overflow-y-auto overscroll-contain border-e p-3 shadow-2xl md:static md:z-auto md:shadow-none">
              <ol className="flex flex-col items-center gap-3">
                {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
                  <li key={n}>
                    <button type="button" aria-current={n === page ? "page" : undefined} aria-label={labels.page.replace("{n}", String(n))}
                      onClick={() => { goTo(n); if (!window.matchMedia("(min-width: 768px)").matches) setThumbs(false); }} className="rd-thumb flex flex-col items-center gap-1 rounded-md p-1">
                      <PdfCanvas doc={doc} number={n} root={thumbRoot} availWidth={112} availHeight={0} view="scroll" zoom={1} defaultRatio={load.kind === "ready" ? load.ratio : 1.4} label="" margin="500px 0px" />
                      <span className="text-xs tabular-nums">{n}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </aside>
          </>
        )}

        <div ref={setScroller} tabIndex={0} role="region" aria-label={title} className="rd-scroll relative min-w-0 flex-1 overflow-auto overscroll-contain">
          {load.kind === "loading" && (
            <div role="status" className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
              <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="animate-spin" style={{ color: "var(--rd-accent)" }}><path d="M12 3a9 9 0 1 0 9 9" /></svg>
              <p className="text-sm" style={{ color: "var(--rd-sub)" }}>{labels.loading}{load.pct !== null ? ` ${load.pct}%` : ""}</p>
            </div>
          )}
          {load.kind === "error" && <p role="alert" className="flex h-full items-center justify-center p-6 text-center text-danger">{load.message}</p>}
          {ready && (
            <div ref={pages} className={`relative flex w-max min-w-full flex-col items-center gap-3 px-3 py-4 sm:gap-4 sm:px-6 ${view === "single" ? "min-h-full justify-center" : ""}`}>
              {(view === "single" ? [page] : Array.from({ length: total }, (_, i) => i + 1)).map((n) => (
                <PdfCanvas key={n} doc={doc} number={n} root={scroller} availWidth={avail.w} availHeight={avail.h} view={view} zoom={zoom}
                  defaultRatio={load.kind === "ready" ? load.ratio : 1.4} label={labels.page.replace("{n}", String(n))} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom bar */}
      {doc && (
        <div className="rd-bar relative z-30 flex items-center justify-center gap-x-3 gap-y-1 border-t px-2 py-1.5 sm:gap-x-10">
          <div className="flex items-center gap-1">
            <button type="button" className="rd-btn" disabled={page <= 1} onClick={() => goTo(page - 1)} aria-label={labels.prev} title={labels.prev}><Icon name="prev" flip /></button>
            <label className="flex items-center gap-1.5 text-sm">
              <span className="sr-only">{labels.goToPage}</span>
              <input dir="ltr" inputMode="numeric" autoComplete="off" value={draft ?? String(page)} aria-label={labels.goToPage}
                onFocus={(e) => e.currentTarget.select()} onChange={(e) => setDraft(e.target.value)} onBlur={commitDraft}
                onKeyDown={(e) => { if (e.key === "Enter") { commitDraft(); scroller?.focus({ preventScroll: true }); } else if (e.key === "Escape") { setDraft(null); scroller?.focus({ preventScroll: true }); } }}
                className="rd-input h-9 w-14 rounded-md border text-center tabular-nums" />
              <span aria-hidden="true" className="whitespace-nowrap tabular-nums" style={{ color: "var(--rd-sub)" }}>{labels.pageOf.replace("{n}", String(total))}</span>
            </label>
            <button type="button" className="rd-btn" disabled={page >= total} onClick={() => goTo(page + 1)} aria-label={labels.next} title={labels.next}><NextIcon /></button>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" className="rd-btn" disabled={zoom <= MIN_ZOOM} onClick={() => changeZoom(stepZoom(zoom, -1))} aria-label={labels.zoomOut} title={labels.zoomOut}><Icon name="minus" /></button>
            <button type="button" className="rd-btn min-w-14 px-1 text-sm tabular-nums" onClick={() => changeZoom(1)} aria-label={labels.fit} title={labels.fit}>{Math.round(zoom * 100)}%</button>
            <button type="button" className="rd-btn" disabled={zoom >= MAX_ZOOM} onClick={() => changeZoom(stepZoom(zoom, 1))} aria-label={labels.zoomIn} title={labels.zoomIn}><Icon name="plus" /></button>
          </div>
        </div>
      )}
    </div>
  );
}
