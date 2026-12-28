import { describe, expect, it } from "vitest";
import { COVER_TONES, coverLines, coverTitleSize, coverTone, type CoverLine } from "@/modules/library/cover";

const book = { title: "Sharh Jami", title_ur: "شرح جامی", title_ar: "شرح الجامي" };

describe("which tone a cover takes", () => {
  it("is the same every time for the same book and always one of the tones", () => {
    const id = "6f1c2c3e-9a41-4b53-8a3d-0d6a5b1c7e90";
    expect(coverTone(id)).toBe(coverTone(id));
    expect(coverTone(id)).toBeGreaterThanOrEqual(0);
    expect(coverTone(id)).toBeLessThan(COVER_TONES);
    expect(coverTone("")).toBeLessThan(COVER_TONES);
  });

  it("spreads ids that share a long prefix across every tone", () => {
    const seen = new Set<number>();
    for (let i = 0; i < 60; i += 1) seen.add(coverTone(`6f1c2c3e-9a41-4b53-8a3d-0d6a5b1c7e${String(i).padStart(2, "0")}`));
    expect([...seen].sort()).toEqual([0, 1, 2]);
  });
});

describe("which title leads the cover", () => {
  it("leads with the Arabic title on the English site and puts the English title second", () => {
    expect(coverLines(book, "en-pk")).toEqual({ main: { text: "شرح الجامي", lang: "ar" }, sub: { text: "Sharh Jami", lang: "en" } });
  });

  it("falls back to the Urdu title when there is no Arabic one", () => {
    expect(coverLines({ ...book, title_ar: null }, "en-pk").main).toEqual({ text: "شرح جامی", lang: "ur" });
    expect(coverLines({ ...book, title_ar: "   " }, "en-pk").main.lang).toBe("ur");
  });

  it("is English only when the book has no other script", () => {
    expect(coverLines({ title: "Sharh Jami", title_ur: null, title_ar: null }, "en-pk")).toEqual({ main: { text: "Sharh Jami", lang: "en" }, sub: null });
  });

  it("leads with Urdu on the Urdu site and Arabic on the Arabic site", () => {
    expect(coverLines(book, "ur-pk").main).toEqual({ text: "شرح جامی", lang: "ur" });
    expect(coverLines(book, "ur-pk").sub).toEqual({ text: "Sharh Jami", lang: "en" });
    expect(coverLines(book, "ar").main).toEqual({ text: "شرح الجامي", lang: "ar" });
  });

  it("uses the English title when the visitor's own-language title is missing", () => {
    expect(coverLines({ ...book, title_ur: null }, "ur-pk")).toEqual({ main: { text: "Sharh Jami", lang: "en" }, sub: null });
    expect(coverLines({ ...book, title_ar: null }, "ar")).toEqual({ main: { text: "Sharh Jami", lang: "en" }, sub: null });
  });

  it("does not repeat a title that is the same in two languages", () => {
    expect(coverLines({ title: "Sharh Jami", title_ur: "Sharh Jami", title_ar: null }, "en-pk")).toEqual({ main: { text: "Sharh Jami", lang: "en" }, sub: null });
  });

  it("tidies stray whitespace", () => {
    expect(coverLines({ title: "  Sharh \n Jami ", title_ur: null, title_ar: null }, "en-pk").main.text).toBe("Sharh Jami");
  });
});

describe("how large the title is set", () => {
  const sizeOf = (text: string, lang: CoverLine["lang"]) => coverTitleSize({ text, lang });

  it("steps down as the title gets longer and never grows", () => {
    for (const lang of ["en", "ur", "ar"] as const) {
      const sizes = [5, 15, 30, 60].map((n) => sizeOf("x".repeat(n), lang));
      expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
      expect(new Set(sizes).size).toBe(4);
    }
  });

  it("keeps the smallest size readable (at least 9 percent of the cover width)", () => {
    for (const lang of ["en", "ur", "ar"] as const) expect(sizeOf("x".repeat(200), lang)).toBeGreaterThanOrEqual(9);
  });

  it("counts letters, not UTF-16 units", () => {
    expect(sizeOf("\u{1D400}".repeat(10), "en")).toBe(sizeOf("x".repeat(10), "en"));
  });
});
