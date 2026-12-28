import { describe, expect, it } from "vitest";
import { buildLayout, contrast, fitLines, isHex, isRtlText, LINE_HEIGHT, mix, paletteFor, POSTER_SIZES, readableOn, wrapWords, type Measure, type PosterInput } from "@/modules/academy-platform/poster";

// Every character is half the font size wide: easy to reason about, and the same for every font.
const measure: Measure = (text, px) => text.length * px * 0.5;

const input = (over: Partial<PosterInput> = {}): PosterInput => ({ name: "Ilm Academy", headline: "Admissions open", subtitle: "Dars-e-Nizami year 1", details: ["Starts 1 December", "Monday to Friday, 5 pm"], contact: "0300 1234567", web: "ilm.example/a/demo", hasLogo: true, rtl: "nastaliq", ...over });

describe("isRtlText", () => {
  it("recognises Urdu and Arabic script, also mixed with digits or Latin", () => {
    expect(isRtlText("داخلے جاری ہیں")).toBe(true);
    expect(isRtlText("بسم اللہ")).toBe(true);
    expect(isRtlText("فیس Rs 500")).toBe(true);
  });
  it("leaves Latin text and phone numbers alone", () => {
    expect(isRtlText("Admissions open")).toBe(false);
    expect(isRtlText("0300 1234567")).toBe(false);
    expect(isRtlText("")).toBe(false);
  });
});

describe("wrapWords", () => {
  const width = (s: string) => s.length * 10;
  it("breaks at spaces without going past the width", () => {
    expect(wrapWords(width, "one two three four", 100)).toEqual(["one two", "three four"]);
    expect(wrapWords(width, "one two three four", 90)).toEqual(["one two", "three", "four"]);
  });
  it("keeps a word that is too long on its own line", () => {
    expect(wrapWords(width, "a extraordinarily b", 60)).toEqual(["a", "extraordinarily", "b"]);
  });
  it("returns nothing for blank text", () => {
    expect(wrapWords(width, "   ", 100)).toEqual([]);
  });
});

describe("fitLines", () => {
  const widthOf = (s: string, px: number) => s.length * px * 0.5;
  it("keeps the starting size when the text already fits", () => {
    expect(fitLines(widthOf, "Admissions open", 800, 2, 100, 40)).toEqual({ px: 100, lines: ["Admissions open"] });
  });
  it("wraps to a second line before shrinking when two lines are allowed", () => {
    const r = fitLines(widthOf, "Admissions open for the new session", 700, 2, 100, 40);
    expect(r.lines.length).toBeLessThanOrEqual(2);
    expect(r.px).toBeLessThanOrEqual(100);
    for (const l of r.lines) expect(widthOf(l, r.px)).toBeLessThanOrEqual(700);
  });
  it("never goes below the smallest size, and cuts the extra lines with dots", () => {
    const r = fitLines(widthOf, "word ".repeat(80).trim(), 400, 2, 100, 40);
    expect(r.px).toBe(40);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[1].endsWith("...")).toBe(true);
  });
  it("has no lines for blank text", () => {
    expect(fitLines(widthOf, "  ", 400, 2, 100, 40).lines).toEqual([]);
  });
});

describe("buildLayout", () => {
  for (const size of POSTER_SIZES) {
    it(`fits every block inside the ${size.label} frame`, () => {
      const l = buildLayout(measure, input(), size.w, size.h);
      expect(l.fits).toBe(true);
      const all = [l.name, l.headline, l.subtitle, ...l.details, l.contact, l.web].filter(Boolean) as { y: number; h: number }[];
      for (const b of all) {
        expect(b.y).toBeGreaterThanOrEqual(l.pad - 0.5);
        expect(b.y + b.h).toBeLessThanOrEqual(size.h - l.pad + 0.5);
      }
      expect(l.card).not.toBeNull();
      expect(l.card!.y + l.card!.h).toBeLessThanOrEqual(size.h - l.pad + 0.5);
    });
  }

  it("places the blocks top to bottom without overlapping", () => {
    const l = buildLayout(measure, input(), 1080, 1920);
    const order = [l.name, l.headline, l.subtitle, ...l.details, l.contact, l.web].filter(Boolean) as { y: number; h: number }[];
    for (let i = 1; i < order.length; i++) expect(order[i].y).toBeGreaterThanOrEqual(order[i - 1].y + order[i - 1].h - 0.5);
    expect(l.logo!.y + l.logo!.size).toBeLessThanOrEqual(l.name!.y);
    expect(l.rule).not.toBeNull();
  });

  it("shrinks everything on a square poster with a lot of text, rather than overflowing", () => {
    const l = buildLayout(measure, input({ headline: "New batch starting soon for adults and children", details: ["Line one of the details here", "Line two of the details here", "Line three of the details here", "Line four of the details here"], rtl: "nastaliq" }), 1080, 1080);
    expect(l.scale).toBeLessThan(1);
    expect(l.scale).toBeGreaterThanOrEqual(0.55);
  });

  it("gives Urdu text the tall Nastaliq line height and a right-to-left flag", () => {
    const l = buildLayout(measure, input({ headline: "داخلے جاری ہیں" }), 1080, 1920);
    expect(l.headline!.rtl).toBe(true);
    expect(l.headline!.font).toBe("nastaliq");
    expect(l.headline!.lh).toBeCloseTo(l.headline!.px * LINE_HEIGHT.nastaliq, 5);
  });

  it("uses the chosen Urdu and Arabic style, and the Latin fonts for English", () => {
    expect(buildLayout(measure, input({ headline: "داخلے جاری ہیں", rtl: "amiri" }), 1080, 1920).headline!.font).toBe("amiri");
    const en = buildLayout(measure, input(), 1080, 1920);
    expect(en.headline!.font).toBe("serif");
    expect(en.headline!.bold).toBe(false);
    expect(en.subtitle!.font).toBe("sans");
  });

  it("leaves out what is blank: no logo, no card, no rule", () => {
    const l = buildLayout(measure, input({ hasLogo: false, subtitle: "", details: [], contact: "", web: "" }), 1080, 1080);
    expect(l.logo).toBeNull();
    expect(l.card).toBeNull();
    expect(l.rule).toBeNull();
    expect(l.headline).not.toBeNull();
  });

  it("copes with nothing at all", () => {
    const l = buildLayout(measure, input({ name: "", headline: "", subtitle: "", details: [], contact: "", web: "", hasLogo: false }), 1080, 1080);
    expect(l.fits).toBe(true);
    expect(l.headline).toBeNull();
  });

  it("uses at most four detail lines", () => {
    const l = buildLayout(measure, input({ details: ["a", "b", "c", "d", "e", "f"] }), 1080, 1920);
    expect(l.details).toHaveLength(4);
  });
});

describe("colours", () => {
  it("validates hex colours", () => {
    expect(isHex("#0e5a43")).toBe(true);
    expect(isHex("#0E5A43")).toBe(true);
    expect(isHex("0e5a43")).toBe(false);
    expect(isHex("#fff")).toBe(false);
    expect(isHex(null)).toBe(false);
  });

  it("mixes two colours", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#102030", "#102030", 0.7)).toBe("#102030");
    expect(mix("#ff0000", "#0000ff", 0)).toBe("#ff0000");
  });

  it("picks white on dark and dark on light", () => {
    expect(readableOn("#0e5a43")).toBe("#ffffff");
    expect(readableOn("#e9c46a")).toBe("#14201b");
    expect(readableOn("#ffffff")).toBe("#14201b");
    expect(readableOn("#000000")).toBe("#ffffff");
  });

  it("keeps the headline readable on every template, whatever the brand colour", () => {
    for (const brand of ["#0e5a43", "#e9c46a", "#ffffff", "#000000", "#ff69b4", "#08323f"]) {
      for (const id of ["brand", "paper", "night"] as const) {
        const p = paletteFor(id, brand, "#e9c46a");
        expect(contrast(p.headline, p.bg), `${id} headline on ${brand}`).toBeGreaterThanOrEqual(3);
        expect(contrast(p.cardText, p.cardBg), `${id} card on ${brand}`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(p.body, p.bg), `${id} body on ${brand}`).toBeGreaterThanOrEqual(3);
      }
    }
  });
});
