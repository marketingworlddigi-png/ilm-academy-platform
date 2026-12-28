import { describe, expect, it } from "vitest";
import { nameFor, toMenuBoards } from "@/modules/library/queries";
import { coverPublicUrl } from "@/modules/library/urls";
import { absoluteUrl } from "@/lib/site";

const n = { name_en: "Fiqh", name_ur: "فقہ", name_ar: null };

describe("nameFor", () => {
  it("uses the visitor's language and falls back to English", () => {
    expect(nameFor(n, "en-pk")).toBe("Fiqh");
    expect(nameFor(n, "ur-pk")).toBe("فقہ");
    expect(nameFor(n, "ar")).toBe("Fiqh"); // no Arabic name stored
  });
});

describe("coverPublicUrl", () => {
  it("returns null without a path and encodes each segment", () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
    expect(coverPublicUrl(null)).toBeNull();
    expect(coverPublicUrl("a b/cover.jpg", "2026-01-01T00:00:00Z")).toBe(
      "https://x.supabase.co/storage/v1/object/public/covers-public/a%20b/cover.jpg?v=2026-01-01T00%3A00%3A00Z");
  });
});

describe("absoluteUrl", () => {
  it("joins the configured origin without a double slash", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://ilm.example/";
    expect(absoluteUrl("/en-pk/library")).toBe("https://ilm.example/en-pk/library");
  });
});

describe("toMenuBoards", () => {
  const rows = [
    { slug: "kanz", name_en: "Kanz-ul-Madaris", name_ur: "کنز المدارس", name_ar: null,
      levels: [
        { slug: "ula", name_en: "Ula (First Year) - Grade 9", name_ur: "اولیٰ (پہلا سال)", name_ar: null },
        { slug: "thaniya", name_en: "Thaniya (Second Year) - Grade 10", name_ur: null, name_ar: null },
      ] },
    { slug: "empty", name_en: "Empty Board", name_ur: null, name_ar: null, levels: null },
  ];

  it("resolves names for the visitor's language and drops the parenthetical and school-system equivalent", () => {
    const en = toMenuBoards(rows, "en-pk");
    expect(en[0].name).toBe("Kanz-ul-Madaris");
    expect(en[0].levels).toEqual([{ slug: "ula", name: "Ula" }, { slug: "thaniya", name: "Thaniya" }]);
    const ur = toMenuBoards(rows, "ur-pk");
    expect(ur[0].name).toBe("کنز المدارس");
    expect(ur[0].levels[0].name).toBe("اولیٰ");
    expect(ur[0].levels[1].name).toBe("Thaniya"); // no Urdu name stored: falls back to English
  });

  it("keeps a board that has no darajat, with an empty list", () => {
    expect(toMenuBoards(rows, "en-pk")[1]).toEqual({ slug: "empty", name: "Empty Board", levels: [] });
  });
});
