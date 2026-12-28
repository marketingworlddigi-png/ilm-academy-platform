// The poster maker's layout, kept free of the canvas so it can be tested: given a way to measure text it works out what fits where.
// The canvas painting (colours, fonts, the pattern) lives in the poster page; this file decides sizes, line breaks and positions.

export type FontKey = "serif" | "sans" | "nastaliq" | "urdusans" | "amiri";
export type RtlStyle = "nastaliq" | "urdusans" | "amiri";
export type Measure = (text: string, px: number, font: FontKey, bold: boolean) => number;

export const POSTER_SIZES = [
  { id: "status", label: "WhatsApp status or story", note: "1080 x 1920, tall", w: 1080, h: 1920 },
  { id: "square", label: "Instagram or Facebook post", note: "1080 x 1080, square", w: 1080, h: 1080 },
  { id: "a4", label: "A4 for printing", note: "1654 x 2339, 200 dpi", w: 1654, h: 2339 },
] as const;
export type PosterSizeId = (typeof POSTER_SIZES)[number]["id"];

/** Lines of Nastaliq and Arabic script need far more room than Latin, or their tails and dots collide with the next line. */
export const LINE_HEIGHT: Record<FontKey, number> = { serif: 1.1, sans: 1.3, nastaliq: 1.9, urdusans: 1.6, amiri: 1.55 };

/** True when the text contains any Arabic-script letter (Arabic, Urdu, Persian), so it is set right to left in an Urdu/Arabic font. */
export const isRtlText = (s: string): boolean => /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/.test(s);

export type PosterInput = {
  name: string; headline: string; subtitle: string; details: string[]; contact: string; web: string; hasLogo: boolean; rtl: RtlStyle;
};

export type Placed = { lines: string[]; px: number; lh: number; font: FontKey; bold: boolean; rtl: boolean; y: number; h: number };

export type PosterLayout = {
  w: number; h: number; pad: number; scale: number; fits: boolean;
  logo: { size: number; y: number } | null;
  name: Placed | null; headline: Placed | null; rule: { y: number; h: number } | null; subtitle: Placed | null; details: Placed[];
  card: { y: number; h: number; pad: number } | null; contact: Placed | null; web: Placed | null;
};

/** Greedy word wrap. A word wider than the line stays on a line of its own. */
export function wrapWords(widthOf: (s: string) => number, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && widthOf(next) > maxWidth) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** The largest size between startPx and minPx at which the text fits in maxLines lines of maxWidth. At the smallest size, extra lines are cut with an ellipsis. */
export function fitLines(widthOf: (s: string, px: number) => number, text: string, maxWidth: number, maxLines: number, startPx: number, minPx: number): { px: number; lines: string[] } {
  if (!text.trim()) return { px: startPx, lines: [] };
  let px = Math.max(minPx, startPx);
  for (;;) {
    const lines = wrapWords((s) => widthOf(s, px), text, maxWidth);
    const fits = lines.length <= maxLines && lines.every((l) => widthOf(l, px) <= maxWidth);
    if (fits) return { px, lines };
    if (px <= minPx) {
      if (lines.length <= maxLines) return { px, lines };
      const cut = lines.slice(0, maxLines);
      cut[maxLines - 1] = `${cut[maxLines - 1]}...`;
      return { px, lines: cut };
    }
    px = Math.max(minPx, Math.floor(px * 0.94));
  }
}

type Role = "display" | "body";
type Weight = "display" | "strong" | "plain";

/** Latin text uses the serif for the headline and the sans for everything else; Arabic-script text uses the chosen Urdu/Arabic style. */
export function fontFor(text: string, role: Role, rtl: RtlStyle): { font: FontKey; rtl: boolean } {
  if (isRtlText(text)) return { font: rtl, rtl: true };
  return { font: role === "display" ? "serif" : "sans", rtl: false };
}

const clean = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

function attempt(measure: Measure, input: PosterInput, w: number, h: number, scale: number): PosterLayout {
  const u = w / 1080;
  const k = u * scale;
  const tall = h / w;
  const pad = 84 * u;
  const maxW = w - 2 * pad;

  const make = (text: string, role: Role, weight: Weight, startPx: number, minPx: number, maxLines: number, width = maxW): Placed | null => {
    const t = clean(text, 120);
    if (!t) return null;
    const { font, rtl } = fontFor(t, role, input.rtl);
    // Instrument Serif has no bold. The Urdu and Arabic fonts read better bold at display sizes.
    const bold = weight === "strong" || (weight === "display" && font !== "serif");
    const { px, lines } = fitLines((s, size) => measure(s, size, font, bold), t, width, maxLines, startPx, minPx);
    const lh = px * LINE_HEIGHT[font];
    return { lines, px, lh, font, bold, rtl, y: 0, h: lines.length * lh };
  };

  const name = make(input.name, "body", "strong", 38 * k, 24 * u, 1);
  const headline = make(input.headline, "display", "display", (tall > 1.5 ? 130 : tall > 1.2 ? 118 : 100) * k, 44 * u, tall > 1.2 ? 3 : 2);
  const subtitle = make(input.subtitle, "body", "strong", 56 * k, 32 * u, 2);
  const details = input.details.slice(0, 4).map((d) => make(d, "body", "plain", 40 * k, 26 * u, 2)).filter((x): x is Placed => !!x);

  const cardPad = 38 * k;
  const contact = make(input.contact, "body", "strong", 46 * k, 28 * u, 1, maxW - 2 * cardPad);
  const web = make(input.web, "body", "plain", 34 * k, 22 * u, 1, maxW - 2 * cardPad);

  const gapS = 22 * k, gapM = 40 * k, gapL = 64 * k;
  const logoSize = input.hasLogo ? 132 * k : 0;

  const headerH = (logoSize || 0) + (logoSize && name ? gapS : 0) + (name?.h ?? 0);
  const hasCard = !!(contact || web);
  const cardH = hasCard ? 2 * cardPad + (contact?.h ?? 0) + (contact && web ? gapS * 0.5 : 0) + (web?.h ?? 0) : 0;

  const ruleH = 6 * k;
  const groupItems: { h: number }[] = [];
  if (headline) groupItems.push({ h: headline.h });
  const hasBelow = !!subtitle || details.length > 0;
  if (headline && hasBelow) groupItems.push({ h: ruleH });
  if (subtitle) groupItems.push({ h: subtitle.h });
  for (const d of details) groupItems.push({ h: d.h });
  const groupH = groupItems.reduce((n, g) => n + g.h, 0) + Math.max(0, groupItems.length - 1) * gapM;

  const sections = [headerH > 0, groupH > 0, hasCard].filter(Boolean).length;
  const need = headerH + groupH + cardH + Math.max(0, sections - 1) * gapL;
  const available = h - 2 * pad;

  // Header at the top, the card at the bottom, the main text centred in the room between them.
  const regionTop = pad + headerH;
  const regionBottom = hasCard ? h - pad - cardH : h - pad;
  const groupY = regionTop + Math.max(0, (regionBottom - regionTop - groupH) / 2);

  let logo: PosterLayout["logo"] = null;
  let y = pad;
  if (logoSize) { logo = { size: logoSize, y }; y += logoSize + gapS; }
  if (name) name.y = y;

  let cursor = groupY;
  let rule: PosterLayout["rule"] = null;
  const place = (p: Placed | null) => { if (p) { p.y = cursor; cursor += p.h + gapM; } };
  place(headline);
  if (headline && hasBelow) { rule = { y: cursor, h: ruleH }; cursor += ruleH + gapM; }
  place(subtitle);
  details.forEach(place);

  let card: PosterLayout["card"] = null;
  if (hasCard) {
    card = { y: h - pad - cardH, h: cardH, pad: cardPad };
    let cy = card.y + cardPad;
    if (contact) { contact.y = cy; cy += contact.h + gapS * 0.5; }
    if (web) web.y = cy;
  }

  return { w, h, pad, scale, fits: need <= available, logo, name, headline, rule, subtitle, details, card, contact, web };
}

/** Lays the poster out at full size, shrinking every text step by step until it all fits the height (never below 55%). */
export function buildLayout(measure: Measure, input: PosterInput, w: number, h: number): PosterLayout {
  let scale = 1;
  for (;;) {
    const layout = attempt(measure, input, w, h, scale);
    if (layout.fits || scale <= 0.55) return layout;
    scale = Math.round((scale - 0.05) * 100) / 100;
  }
}

// ---- Colour helpers ----

export const isHex = (s: string | null | undefined): s is string => !!s && /^#[0-9a-f]{6}$/i.test(s);

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
}

/** Mixes two colours: t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const lin = hexToRgb(hex).map((v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

export const contrast = (a: string, b: string): number => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (hi + 0.05) / (lo + 0.05);
};

/** White or near-black, whichever reads better on the given background. */
export const readableOn = (bg: string): string => (contrast(bg, "#ffffff") >= contrast(bg, "#14201b") ? "#ffffff" : "#14201b");

export type PosterPalette = { bg: string; pattern: string; patternAlpha: number; headline: string; subtitle: string; body: string; rule: string; cardBg: string; cardText: string; cardSub: string; frame: string | null; logoBg: string };
export type TemplateId = "brand" | "paper" | "night";
export const TEMPLATES: { id: TemplateId; label: string; note: string }[] = [
  { id: "brand", label: "Brand colour", note: "Your main colour as the background" },
  { id: "paper", label: "Paper", note: "Cream with a frame, good for printing" },
  { id: "night", label: "Night", note: "Dark with your accent colour for the headline" },
];

/** Every text colour is chosen against the colour behind it, so a pale brand colour never gives white-on-white. */
export function paletteFor(id: TemplateId, brand: string, accent: string): PosterPalette {
  if (id === "paper") {
    const bg = "#fbf6ea";
    const card = readableOn(brand) === "#ffffff" ? brand : mix(brand, "#000000", 0.55);
    return { bg, pattern: brand, patternAlpha: 0.07, headline: card, subtitle: "#14201b", body: "#2f3b36", rule: accent, cardBg: card, cardText: readableOn(card), cardSub: mix(readableOn(card), card, 0.25), frame: accent, logoBg: "#ffffff" };
  }
  if (id === "night") {
    const bg = mix(brand, "#000000", 0.78);
    const head = contrast(accent, bg) >= 4.5 ? accent : "#ffffff";
    return { bg, pattern: "#ffffff", patternAlpha: 0.06, headline: head, subtitle: "#ffffff", body: mix("#ffffff", bg, 0.15), rule: accent, cardBg: mix(bg, "#ffffff", 0.08), cardText: "#ffffff", cardSub: mix("#ffffff", bg, 0.3), frame: null, logoBg: "#ffffff" };
  }
  const bg = brand;
  const on = readableOn(bg);
  const cardBg = accent;
  return { bg, pattern: on, patternAlpha: 0.08, headline: on, subtitle: contrast(accent, bg) >= 3 ? accent : on, body: mix(on, bg, 0.12), rule: accent, cardBg, cardText: readableOn(cardBg), cardSub: mix(readableOn(cardBg), cardBg, 0.25), frame: null, logoBg: "#ffffff" };
}
