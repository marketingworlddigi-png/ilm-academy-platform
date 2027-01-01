"use client";
/* eslint-disable @next/next/no-img-element -- pictures the academy uploaded, shown as they are */
import { useState } from "react";

const DEFAULT_BRAND = "#0c6a7a";
const DEFAULT_ACCENT = "#f5a623";

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/**
 * The two colour pickers for an academy's page, with a small live picture of how the page header and buttons will look.
 * The pickers are real form fields (brand_color, accent_color), so the surrounding form saves them like any other input.
 * It warns when white text would be hard to read on the chosen main colour.
 */
export function BrandPreview({ name, tagline, logoUrl, coverUrl, brand, accent }: {
  name: string; tagline: string; logoUrl: string | null; coverUrl: string | null; brand: string | null; accent: string | null;
}) {
  const [b, setB] = useState(brand ?? DEFAULT_BRAND);
  const [a, setA] = useState(accent ?? DEFAULT_ACCENT);
  const ratio = contrast(b, "#ffffff");
  const accentInk = luminance(a) > 0.4 ? "#1d1a14" : "#ffffff";
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div className="space-y-4">
        <div>
          <label className="label" htmlFor="brand_color">Main colour</label>
          <div className="flex items-center gap-3">
            <input id="brand_color" name="brand_color" type="color" value={b} onChange={(e) => setB(e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-sheet p-1" />
            <code className="rounded bg-paper-2 px-2 py-1 text-[0.85rem]" dir="ltr">{b}</code>
          </div>
          <p className="mt-1 text-[0.84rem] text-ink-soft">Used for your header, buttons and links.</p>
          {ratio < 4.5 && <p role="status" className="mt-1.5 text-[0.82rem] text-gold-deep">White writing is hard to read on this colour. Choose a darker one.</p>}
        </div>
        <div>
          <label className="label" htmlFor="accent_color">Accent colour</label>
          <div className="flex items-center gap-3">
            <input id="accent_color" name="accent_color" type="color" value={a} onChange={(e) => setA(e.target.value)} className="h-11 w-16 cursor-pointer rounded-lg border border-line bg-sheet p-1" />
            <code className="rounded bg-paper-2 px-2 py-1 text-[0.85rem]" dir="ltr">{a}</code>
          </div>
          <p className="mt-1 text-[0.84rem] text-ink-soft">Used for small highlights and badges.</p>
        </div>
        <button type="button" className="text-[0.85rem] font-semibold text-primary underline-offset-2 hover:underline" onClick={() => { setB(DEFAULT_BRAND); setA(DEFAULT_ACCENT); }}>
          Use the standard colours
        </button>
      </div>

      <figure aria-label="Preview of your page" className="overflow-hidden rounded-2xl border border-line bg-sheet">
        <div className="relative h-24" style={{ background: coverUrl ? `center / cover url("${encodeURI(coverUrl)}")` : `linear-gradient(120deg, ${b}, ${b}cc)` }}>
          <span className="absolute -bottom-6 start-5 grid h-14 w-14 place-items-center overflow-hidden rounded-xl border-2 border-sheet font-display text-xl text-white" style={{ background: b }}>
            {logoUrl ? <img src={logoUrl} alt="" className="h-full w-full object-cover" /> : (name.trim()[0] ?? "A").toUpperCase()}
          </span>
        </div>
        <div className="px-5 pb-5 pt-9">
          <p className="font-display text-[1.35rem] leading-tight text-ink">{name || "Your academy"}</p>
          <p className="mt-0.5 text-[0.88rem] text-ink-soft">{tagline || "Your tagline appears here."}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="rounded-lg px-4 py-2 text-[0.88rem] font-semibold text-white" style={{ background: b }}>Apply now</span>
            <span className="rounded-lg border px-4 py-2 text-[0.88rem] font-semibold" style={{ borderColor: b, color: b }}>View courses</span>
            <span className="rounded-full px-3 py-1 text-[0.84rem] font-bold" style={{ background: a, color: accentInk }}>New batch</span>
          </div>
        </div>
      </figure>
    </div>
  );
}
