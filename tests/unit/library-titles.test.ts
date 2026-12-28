import { describe, expect, it } from "vitest";
import { altTitle, titleOf } from "@/modules/library/titles";

const both = { title: "Madani Qaida", title_ur: "مدنی قاعدہ", title_ar: null };
const all = { title: "Riyad-us-Saliheen", title_ur: "ریاض الصالحین", title_ar: "رياض الصالحين" };
const englishOnly = { title: "Physical Education", title_ur: null, title_ar: null };

describe("titleOf", () => {
  it("uses the visitor's language when the book has that name, otherwise English", () => {
    expect(titleOf(both, "en-pk")).toBe("Madani Qaida");
    expect(titleOf(both, "ur-pk")).toBe("مدنی قاعدہ");
    expect(titleOf(both, "ar")).toBe("Madani Qaida");
    expect(titleOf(all, "ar")).toBe("رياض الصالحين");
  });
  it("ignores a blank name", () => {
    expect(titleOf({ title: "X", title_ur: "  ", title_ar: null }, "ur-pk")).toBe("X");
  });
});

describe("altTitle", () => {
  it("shows the Urdu name beside the English one on the English site", () => {
    expect(altTitle(both, "en-pk")).toEqual({ text: "مدنی قاعدہ", lang: "ur" });
  });
  it("shows the English name beside the Urdu one on the Urdu site", () => {
    expect(altTitle(both, "ur-pk")).toEqual({ text: "Madani Qaida", lang: "en" });
  });
  it("prefers Urdu over Arabic on the English site and English-then-Urdu logic on the Arabic site", () => {
    expect(altTitle(all, "en-pk")).toEqual({ text: "ریاض الصالحین", lang: "ur" });
    expect(altTitle(all, "ar")).toEqual({ text: "ریاض الصالحین", lang: "ur" });
    expect(altTitle(both, "ar")).toEqual({ text: "مدنی قاعدہ", lang: "ur" });
  });
  it("is null when there is no second name, or it equals the main one", () => {
    expect(altTitle(englishOnly, "en-pk")).toBeNull();
    expect(altTitle({ title: "Fiqh", title_ur: "Fiqh", title_ar: null }, "en-pk")).toBeNull();
  });
  it("on the Urdu site with no Urdu name, the English title is already the main one", () => {
    expect(altTitle(englishOnly, "ur-pk")).toBeNull();
  });
});
