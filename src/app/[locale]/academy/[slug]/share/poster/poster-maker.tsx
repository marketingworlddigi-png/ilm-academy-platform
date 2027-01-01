"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Amiri, Instrument_Sans, Instrument_Serif, Noto_Nastaliq_Urdu, Noto_Sans_Arabic } from "next/font/google";
import {
  buildLayout, fontFor, isHex, isRtlText, paletteFor, POSTER_SIZES, TEMPLATES,
  type FontKey, type Placed, type PosterInput, type PosterLayout, type PosterPalette, type PosterSizeId, type RtlStyle, type TemplateId,
} from "@/modules/academy-platform/poster";

// The poster is painted on a canvas so the download is exactly what is shown. These fonts load only on this page, and only when text needs them.
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", display: "swap", preload: false });
const sans = Instrument_Sans({ subsets: ["latin"], display: "swap", preload: false });
const nastaliq = Noto_Nastaliq_Urdu({ subsets: ["arabic"], display: "swap", preload: false });
const urdusans = Noto_Sans_Arabic({ subsets: ["arabic"], display: "swap", preload: false });
const amiri = Amiri({ subsets: ["arabic", "latin"], weight: ["400", "700"], display: "swap", preload: false });

const FAMILY: Record<FontKey, string> = {
  serif: `${serif.style.fontFamily}, Georgia, serif`,
  sans: `${sans.style.fontFamily}, system-ui, sans-serif`,
  nastaliq: `${nastaliq.style.fontFamily}, ${urdusans.style.fontFamily}, sans-serif`,
  urdusans: `${urdusans.style.fontFamily}, sans-serif`,
  amiri: `${amiri.style.fontFamily}, serif`,
};
const fontString = (font: FontKey, bold: boolean, px: number) => `${bold ? 700 : 400} ${Math.round(px)}px ${FAMILY[font]}`;

const HEADLINES = ["Admissions open", "داخلے جاری ہیں", "New batch starting soon", "نیا بیچ شروع ہو رہا ہے"];

export type PosterMakerProps = {
  slug: string; name: string; logoUrl: string | null; brand: string; accent: string; contact: string; web: string; courses: string[];
};

type LogoState = { img: HTMLImageElement | null; failed: boolean };

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** An eight-pointed star, drawn as two squares: the classic shape behind Islamic geometric borders. */
function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  const d = r * Math.SQRT2;
  ctx.beginPath();
  ctx.rect(cx - r, cy - r, 2 * r, 2 * r);
  ctx.moveTo(cx, cy - d); ctx.lineTo(cx + d, cy); ctx.lineTo(cx, cy + d); ctx.lineTo(cx - d, cy); ctx.closePath();
  ctx.stroke();
}

function pattern(ctx: CanvasRenderingContext2D, w: number, h: number, pal: PosterPalette) {
  const cell = w / 5;
  ctx.save();
  ctx.globalAlpha = pal.patternAlpha;
  ctx.strokeStyle = pal.pattern;
  ctx.lineWidth = Math.max(2, w / 540);
  for (let row = 0, y = 0; y < h + cell; row++, y += cell / 2) {
    for (let x = (row % 2 ? cell / 2 : 0); x < w + cell; x += cell) star(ctx, x, y, cell * 0.2);
  }
  ctx.restore();
}

function text(ctx: CanvasRenderingContext2D, b: Placed, cx: number, color: string, alpha = 1) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = b.rtl ? "rtl" : "ltr";
  ctx.font = fontString(b.font, b.bold, b.px);
  b.lines.forEach((line, i) => ctx.fillText(line, cx, b.y + i * b.lh + b.lh / 2));
  ctx.restore();
}

function paint(ctx: CanvasRenderingContext2D, l: PosterLayout, pal: PosterPalette, logo: HTMLImageElement | null) {
  const { w, h } = l;
  const u = w / 1080;
  const cx = w / 2;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, w, h);
  pattern(ctx, w, h, pal);

  if (pal.frame) {
    ctx.save();
    ctx.strokeStyle = pal.frame;
    ctx.lineWidth = 6 * u;
    roundRect(ctx, 34 * u, 34 * u, w - 68 * u, h - 68 * u, 6 * u); ctx.stroke();
    ctx.lineWidth = 2 * u;
    roundRect(ctx, 52 * u, 52 * u, w - 104 * u, h - 104 * u, 4 * u); ctx.stroke();
    ctx.restore();
  }

  if (l.logo && logo) {
    const s = l.logo.size;
    ctx.save();
    ctx.fillStyle = pal.logoBg;
    roundRect(ctx, cx - s / 2, l.logo.y, s, s, s * 0.22); ctx.fill();
    ctx.clip();
    const inner = s * 0.8;
    const k = Math.min(inner / logo.naturalWidth, inner / logo.naturalHeight);
    const lw = logo.naturalWidth * k, lh = logo.naturalHeight * k;
    ctx.drawImage(logo, cx - lw / 2, l.logo.y + (s - lh) / 2, lw, lh);
    ctx.restore();
  }

  if (l.name) text(ctx, l.name, cx, pal.body, 0.92);
  if (l.headline) text(ctx, l.headline, cx, pal.headline);
  if (l.rule) {
    ctx.fillStyle = pal.rule;
    const rw = w * 0.16;
    roundRect(ctx, cx - rw / 2, l.rule.y, rw, l.rule.h, l.rule.h / 2); ctx.fill();
  }
  if (l.subtitle) text(ctx, l.subtitle, cx, pal.subtitle);
  for (const d of l.details) text(ctx, d, cx, pal.body);

  if (l.card) {
    ctx.fillStyle = pal.cardBg;
    roundRect(ctx, l.pad, l.card.y, w - 2 * l.pad, l.card.h, 28 * u); ctx.fill();
    if (l.contact) text(ctx, l.contact, cx, pal.cardText);
    if (l.web) text(ctx, l.web, cx, pal.cardSub);
  }
}

// Whether this device can hand a picture to its share sheet. It never changes while the page is open, so nothing to subscribe to.
const noSubscribe = () => () => {};
const deviceCanShare = () => typeof navigator.canShare === "function";
const serverCanShare = () => false;

export function PosterMaker({ slug, name, logoUrl, brand, accent, contact, web, courses }: PosterMakerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [template, setTemplate] = useState<TemplateId>("brand");
  const [sizeId, setSizeId] = useState<PosterSizeId>("status");
  const [academy, setAcademy] = useState(name);
  const [headline, setHeadline] = useState(HEADLINES[0]);
  const [subtitle, setSubtitle] = useState(courses[0] ?? "");
  const [details, setDetails] = useState("");
  const [phone, setPhone] = useState(contact);
  const [address, setAddress] = useState(web);
  const [showLogo, setShowLogo] = useState(!!logoUrl);
  const [rtl, setRtl] = useState<RtlStyle>("nastaliq");
  const [main, setMain] = useState(isHex(brand) ? brand : "#0e5a43");
  const [gold, setGold] = useState(isHex(accent) ? accent : "#e9c46a");
  const [logo, setLogo] = useState<LogoState>({ img: null, failed: false });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const canShare = useSyncExternalStore(noSubscribe, deviceCanShare, serverCanShare);

  // The logo is fetched with CORS so the canvas stays exportable. If the storage host refuses, the poster is made without it and says so.
  useEffect(() => {
    if (!logoUrl) return;
    let live = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => { if (live) setLogo({ img, failed: false }); };
    img.onerror = () => { if (live) setLogo({ img: null, failed: true }); };
    img.src = logoUrl;
    return () => { live = false; };
  }, [logoUrl]);

  const size = POSTER_SIZES.find((s) => s.id === sizeId) ?? POSTER_SIZES[0];
  const detailLines = details.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 4);
  const useLogo = showLogo && !!logo.img;

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    let live = true;
    const input: PosterInput = { name: academy, headline, subtitle, details: detailLines, contact: phone, web: address, hasLogo: useLogo, rtl };
    (async () => {
      // Text is measured and painted only once the fonts it needs are in, or the line breaks would be worked out on the wrong widths.
      const all = [academy, headline, subtitle, ...detailLines, phone, address].join(" ");
      const needed = new Set<FontKey>(["serif", "sans"]);
      for (const t of [academy, headline, subtitle, ...detailLines, phone, address]) if (t.trim()) needed.add(fontFor(t, "display", rtl).font);
      try {
        await Promise.all([...needed].flatMap((f) => [400, 700].map((wt) => document.fonts.load(`${wt} 48px ${FAMILY[f]}`, all || "Ilm"))));
      } catch { /* a font that fails to load falls back to the next in the list */ }
      if (!live) return;
      const ctx = el.getContext("2d");
      if (!ctx) return;
      el.width = size.w; el.height = size.h;
      const measure = (t: string, px: number, font: FontKey, bold: boolean) => { ctx.font = fontString(font, bold, px); return ctx.measureText(t).width; };
      const layout = buildLayout(measure, input, size.w, size.h);
      const pal = paletteFor(template, isHex(main) ? main : "#0e5a43", isHex(gold) ? gold : "#e9c46a");
      paint(ctx, layout, pal, useLogo ? logo.img : null);
      setNote(layout.fits ? null : "There is a lot of text for this size. Shorten the headline or the details, or pick the taller size.");
    })();
    return () => { live = false; };
    // detailLines is derived from details, so the string is the dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [template, size, academy, headline, subtitle, details, phone, address, useLogo, logo.img, rtl, main, gold]);

  const toBlob = useCallback(() => new Promise<Blob | null>((resolve) => canvas.current ? canvas.current.toBlob(resolve, "image/png") : resolve(null)), []);
  const fileName = `${slug}-poster-${template}-${size.id}.png`;

  const download = async () => {
    setBusy(true);
    try {
      const blob = await toBlob();
      if (!blob) { setNote("The poster could not be saved. Try again, or use a different browser."); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch {
      setNote("The poster could not be saved. If your logo comes from another site, turn the logo off and try again.");
    } finally { setBusy(false); }
  };

  const share = async () => {
    setBusy(true);
    try {
      const blob = await toBlob();
      if (!blob) return;
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: academy });
      else setNote("Sharing a picture is not available in this browser. Use Download instead.");
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) setNote("The poster could not be shared. Use Download instead.");
    } finally { setBusy(false); }
  };

  const chip = (on: boolean) => `rounded-lg border px-3 py-2 text-start text-[0.88rem] transition-colors ${on ? "border-primary bg-primary/10 font-semibold" : "border-line hover:border-muted"}`;
  const headlineRtl = isRtlText(headline);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <div className="space-y-6">
        <fieldset className="rounded-2xl border border-line bg-white p-5">
          <legend className="px-1 font-display text-[1.1rem] text-primary-dark">Look and size</legend>
          <p className="label mt-1">Style</p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Style">
            {TEMPLATES.map((t) => (
              <button key={t.id} type="button" role="radio" aria-checked={template === t.id} onClick={() => setTemplate(t.id)} className={chip(template === t.id)}>
                <span className="block">{t.label}</span><span className="block text-[0.84rem] font-normal text-ink-soft">{t.note}</span>
              </button>
            ))}
          </div>
          <p className="label mt-4">Size</p>
          <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Size">
            {POSTER_SIZES.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={sizeId === s.id} onClick={() => setSizeId(s.id)} className={chip(sizeId === s.id)}>
                <span className="block">{s.label}</span><span className="block text-[0.84rem] font-normal text-ink-soft">{s.note}</span>
              </button>
            ))}
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="poster-main">Main colour</label>
              <input id="poster-main" type="color" value={isHex(main) ? main : "#0e5a43"} onChange={(e) => setMain(e.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-line bg-white p-1" />
            </div>
            <div>
              <label className="label" htmlFor="poster-accent">Accent colour</label>
              <input id="poster-accent" type="color" value={isHex(gold) ? gold : "#e9c46a"} onChange={(e) => setGold(e.target.value)} className="h-10 w-full cursor-pointer rounded-lg border border-line bg-white p-1" />
            </div>
          </div>
          <p className="mt-2 text-[0.84rem] text-ink-soft">The writing colours change by themselves so they stay easy to read on whatever colour you pick.</p>
        </fieldset>

        <fieldset className="rounded-2xl border border-line bg-white p-5">
          <legend className="px-1 font-display text-[1.1rem] text-primary-dark">What it says</legend>
          <div className="mt-1 space-y-4">
            <div>
              <label className="label" htmlFor="poster-headline">Headline</label>
              <input id="poster-headline" className="field" value={headline} maxLength={80} dir={headlineRtl ? "rtl" : undefined} onChange={(e) => setHeadline(e.target.value)} />
              <div className="mt-2 flex flex-wrap gap-2">
                {HEADLINES.map((h) => (
                  <button key={h} type="button" onClick={() => setHeadline(h)} dir={isRtlText(h) ? "rtl" : undefined} className="rounded-full border border-line px-3 py-1 text-[0.82rem] hover:border-primary/60 hover:bg-paper-2">{h}</button>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="poster-sub">Course or line under the headline</label>
              <input id="poster-sub" className="field" value={subtitle} maxLength={80} list="poster-courses" dir={isRtlText(subtitle) ? "rtl" : undefined} onChange={(e) => setSubtitle(e.target.value)} />
              <datalist id="poster-courses">{courses.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
            <div>
              <label className="label" htmlFor="poster-details">Details, one per line (up to 4)</label>
              <textarea id="poster-details" className="field" rows={4} value={details} maxLength={360} placeholder={"Starts 1 December\nMonday to Friday, 5 pm to 6 pm\nOnline and in person"} onChange={(e) => setDetails(e.target.value)} />
              <p className="mt-1 text-[0.84rem] text-ink-soft">Dates, timings and fees are yours to type. Nothing is filled in for you.</p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="poster-phone">Phone or WhatsApp</label>
                <input id="poster-phone" className="field" value={phone} maxLength={60} inputMode="tel" dir="ltr" onChange={(e) => setPhone(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="poster-web">Web address</label>
                <input id="poster-web" className="field" value={address} maxLength={80} dir="ltr" onChange={(e) => setAddress(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label" htmlFor="poster-name">Academy name on the poster</label>
              <input id="poster-name" className="field" value={academy} maxLength={60} dir={isRtlText(academy) ? "rtl" : undefined} onChange={(e) => setAcademy(e.target.value)} />
            </div>
            {logoUrl && (
              <label className="flex items-center gap-2 text-[0.92rem]">
                <input type="checkbox" checked={showLogo && !logo.failed} disabled={logo.failed} onChange={(e) => setShowLogo(e.target.checked)} className="h-4 w-4 accent-primary" />
                Show my logo
              </label>
            )}
            {logoUrl && logo.failed && <p className="text-[0.84rem] text-danger">Your logo could not be loaded into the poster, so it is left out. The rest works as normal.</p>}
            <div>
              <label className="label" htmlFor="poster-rtl">Urdu and Arabic lettering</label>
              <select id="poster-rtl" className="field" value={rtl} onChange={(e) => setRtl(e.target.value as RtlStyle)}>
                <option value="nastaliq">Nastaliq (the classic Urdu calligraphy style)</option>
                <option value="urdusans">Clean (plain and modern)</option>
                <option value="amiri">Naskh (classical Arabic book style)</option>
              </select>
            </div>
          </div>
        </fieldset>
      </div>

      <div className="lg:sticky lg:top-4">
        <div className="rounded-2xl border border-line bg-white p-4">
          <p className="mb-3 text-[0.84rem] font-semibold text-ink-soft">Preview, {size.w} x {size.h}</p>
          {/* The shown width keeps the whole poster inside the screen height; the aspect ratio keeps the shape while the width is capped. */}
          <canvas ref={canvas} width={size.w} height={size.h} aria-label="Preview of your poster" role="img"
            style={{ aspectRatio: `${size.w} / ${size.h}`, width: `min(100%, 26rem, calc((100vh - 14rem) * ${size.w / size.h}))` }}
            className="mx-auto block h-auto rounded-lg border border-line bg-paper-2" />
          {note && <p role="status" className="mt-3 rounded-lg border border-line bg-paper-2 p-3 text-[0.85rem]">{note}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" className="btn btn-primary" onClick={download} disabled={busy}>Download PNG</button>
            {canShare && <button type="button" className="btn btn-ghost" onClick={share} disabled={busy}>Send from this phone</button>}
          </div>
          <p className="mt-3 text-[0.84rem] leading-relaxed text-ink-soft">The picture is made on your device and is not stored on our servers. For printing, take the A4 file to a print shop.</p>
        </div>
      </div>
    </div>
  );
}
