/** Pure rules for the book reader: zoom steps, page sizing, which page is in view and what a key does. No DOM here, so they are unit-tested. */

export type ReaderView = "scroll" | "single";
export type ReaderTheme = "light" | "sepia" | "night";

export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3] as const;
export const MIN_ZOOM = ZOOM_STEPS[0];
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1];
/** In continuous mode a page is never wider than this at 100%, so a large monitor does not stretch a book into a poster. */
export const MAX_PAGE_WIDTH = 920;
/** A canvas above this many pixels is drawn smaller and stretched by CSS (phone browsers refuse very large canvases). */
export const MAX_CANVAS_PIXELS = 12_000_000;

export function clampPage(n: number, total: number): number {
  if (!Number.isFinite(n) || total < 1) return 1;
  return Math.min(Math.max(Math.round(n), 1), total);
}

/** The next zoom step above or below `zoom`; stays put at the ends. Works for any current value, not only the steps. */
export function stepZoom(zoom: number, dir: 1 | -1): number {
  if (dir === 1) return ZOOM_STEPS.find((s) => s > zoom + 0.001) ?? MAX_ZOOM;
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) if (ZOOM_STEPS[i] < zoom - 0.001) return ZOOM_STEPS[i];
  return MIN_ZOOM;
}

export type FitInput = {
  /** Room the page may use, in CSS px. */
  availWidth: number;
  availHeight: number;
  /** Page height divided by page width. */
  ratio: number;
  view: ReaderView;
  zoom: number;
};

/** CSS width of a page. Continuous mode fits the width; single-page mode fits the whole page on screen. Zoom multiplies either. */
export function pageWidth({ availWidth, availHeight, ratio, view, zoom }: FitInput): number {
  const safeRatio = ratio > 0 ? ratio : 1.4;
  const base = view === "single"
    ? Math.min(availWidth, availHeight / safeRatio)
    : Math.min(availWidth, MAX_PAGE_WIDTH);
  return Math.max(Math.floor(base * zoom), 40);
}

/** Largest render scale (device pixels per PDF unit) that keeps the canvas within MAX_CANVAS_PIXELS. */
export function renderScale(cssWidth: number, naturalWidth: number, naturalHeight: number, dpr: number): number {
  const wanted = (cssWidth / naturalWidth) * Math.min(Math.max(dpr, 1), 2);
  const cap = Math.sqrt(MAX_CANVAS_PIXELS / (naturalWidth * naturalHeight));
  return Math.min(wanted, cap);
}

/**
 * The 1-based page that is "current" for a scroll position: the last page whose top is above the reading line.
 * `topOf(i)` is the offset of page i (0-based) from the top of the scroll area; offsets ascend. A binary search reads only
 * a handful of pages, so this is cheap on every scroll frame even for a 500-page book.
 */
export function pageAtOffset(count: number, topOf: (i: number) => number, line: number): number {
  if (count <= 0) return 1;
  let lo = 0;
  let hi = count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (topOf(mid) <= line) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/** Text typed into the page box: a whole number inside the book, otherwise null. */
export function parsePageInput(text: string, total: number): number | null {
  const s = text.trim();
  if (!/^\d{1,6}$/.test(s)) return null;
  const n = Number(s);
  return n >= 1 && n <= total ? n : null;
}

export type KeyEffect = "prev" | "next" | "first" | "last" | "zoom-in" | "zoom-out" | "zoom-reset" | "fullscreen";

/**
 * What a key press does. Arrow keys follow the reading direction (in right-to-left languages the right arrow goes back),
 * and in continuous mode the browser's own scrolling is left alone: only single-page mode turns pages by key.
 */
export function keyEffect(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }, ctx: { rtl: boolean; view: ReaderView }): KeyEffect | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  switch (e.key) {
    case "+": case "=": return "zoom-in";
    case "-": case "_": return "zoom-out";
    case "0": return "zoom-reset";
    case "f": case "F": return "fullscreen";
  }
  if (ctx.view !== "single") return null;
  switch (e.key) {
    case "ArrowLeft": return ctx.rtl ? "next" : "prev";
    case "ArrowRight": return ctx.rtl ? "prev" : "next";
    case "PageUp": return "prev";
    case "PageDown": return "next";
    case "Home": return "first";
    case "End": return "last";
  }
  return null;
}

export function parseView(v: unknown): ReaderView {
  return v === "single" ? "single" : "scroll";
}

export function parseTheme(v: unknown): ReaderTheme {
  return v === "sepia" || v === "night" ? v : "light";
}
